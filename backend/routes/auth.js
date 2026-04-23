// Authentication routes
const express = require('express');
const router = express.Router();
const User = require('../models/User');
const { generateToken, generateRefreshToken, verifyRefreshToken, verifyToken, rateLimit } = require('../middleware/auth');
const bcrypt = require('bcryptjs');

// Apply rate limiting to auth routes
router.use(rateLimit(15 * 60 * 1000, 100)); // 100 requests per 15 minutes

/**
 * @route   POST /api/auth/register
 * @desc    Register a new staff user (admin or service_provider)
 * @access  Private (Admin only)
 */
router.post('/register', verifyToken, async (req, res) => {
    try {
        // Check if requester is admin
        const requester = await User.findById(req.userId);
        if (!requester || requester.role !== 'admin') {
            return res.status(403).json({
                success: false,
                message: 'Only admins can register new staff users'
            });
        }

        const { email, username, password, firstName, lastName, role } = req.body;

        // Validate required fields
        if (!email || !username || !password) {
            return res.status(400).json({
                success: false,
                message: 'Email, username, and password are required'
            });
        }

        // Validate role
        if (role && !['service_provider', 'admin'].includes(role)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid role. Must be service_provider or admin'
            });
        }

        // Check if user already exists
        const existingUser = await User.findOne({
            $or: [{ email: email.toLowerCase() }, { username }]
        });

        if (existingUser) {
            return res.status(400).json({
                success: false,
                message: 'User with this email or username already exists'
            });
        }

        // Create new staff user
        const user = new User({
            email: email.toLowerCase(),
            username,
            password,
            firstName,
            lastName,
            role: role || 'service_provider',
            isVerified: true,
            emailVerified: true
        });

        await user.save();

        // Generate tokens
        const token = generateToken(user);
        const refreshToken = generateRefreshToken(user);

        // Return user data (excluding sensitive information)
        const userData = user.toPublicJSON();

        res.status(201).json({
            success: true,
            message: 'Staff user registered successfully',
            user: userData,
            token,
            refreshToken
        });

    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error during registration',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   POST /api/auth/login
 * @desc    Login user
 * @access  Public
 */
router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        // Validate required fields
        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: 'Email and password are required'
            });
        }

        // Find user by email
        const user = await User.findByEmail(email);
        
        if (!user) {
            return res.status(401).json({
                success: false,
                message: 'Invalid credentials'
            });
        }

        // Check if account is locked
        if (user.isLocked()) {
            return res.status(423).json({
                success: false,
                message: 'Account is locked. Please try again later.'
            });
        }

        // Check password
        const isPasswordValid = await user.comparePassword(password);
        
        if (!isPasswordValid) {
            // Increment login attempts
            await user.incLoginAttempts();
            
            return res.status(401).json({
                success: false,
                message: 'Invalid credentials'
            });
        }

        // Reset login attempts on successful login
        await user.resetLoginAttempts();

        // Update last login
        user.lastLogin = new Date();
        await user.save();

        // Generate tokens
        const token = generateToken(user);
        const refreshToken = generateRefreshToken(user);

        // Return user data (excluding sensitive information)
        const userData = user.toPublicJSON();

        res.json({
            success: true,
            message: 'Login successful',
            user: userData,
            token,
            refreshToken
        });

    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error during login',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   POST /api/auth/refresh
 * @desc    Refresh access token
 * @access  Public
 */
router.post('/refresh', async (req, res) => {
    try {
        const { refreshToken } = req.body;

        if (!refreshToken) {
            return res.status(400).json({
                success: false,
                message: 'Refresh token is required'
            });
        }

        // Verify refresh token
        const decoded = verifyRefreshToken(refreshToken);
        
        if (!decoded || decoded.tokenType !== 'refresh') {
            return res.status(401).json({
                success: false,
                message: 'Invalid refresh token'
            });
        }

        // Find user
        const user = await User.findById(decoded.userId);
        
        if (!user) {
            return res.status(401).json({
                success: false,
                message: 'User not found'
            });
        }

        // Generate new tokens
        const newToken = generateToken(user);
        const newRefreshToken = generateRefreshToken(user);

        res.json({
            success: true,
            message: 'Token refreshed successfully',
            token: newToken,
            refreshToken: newRefreshToken
        });

    } catch (error) {
        console.error('Token refresh error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error during token refresh',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   GET /api/auth/profile
 * @desc    Get current user profile
 * @access  Private
 */
router.get('/profile', verifyToken, async (req, res) => {
    try {
        // This route should be protected by verifyToken middleware
        // For now, we'll assume req.userId is set by middleware
        if (!req.userId) {
            return res.status(401).json({
                success: false,
                message: 'Authentication required'
            });
        }

        if (req.userId === 'dev-admin-id') {
            return res.json({
                success: true,
                user: {
                    _id: 'dev-admin-id',
                    username: 'DevAdmin',
                    email: 'admin@local.dev',
                    role: 'admin'
                }
            });
        }

        const user = await User.findById(req.userId);
        
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        // Return user data (excluding sensitive information)
        const userData = user.toPublicJSON();

        res.json({
            success: true,
            user: userData
        });

    } catch (error) {
        console.error('Profile fetch error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching profile',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   PUT /api/auth/profile
 * @desc    Update user profile
 * @access  Private
 */
router.put('/profile', async (req, res) => {
    try {
        if (!req.userId) {
            return res.status(401).json({
                success: false,
                message: 'Authentication required'
            });
        }

        const user = await User.findById(req.userId);
        
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        // Update allowed fields
        const { firstName, lastName, phone, avatar } = req.body;
        
        if (firstName !== undefined) user.firstName = firstName;
        if (lastName !== undefined) user.lastName = lastName;
        if (phone !== undefined) user.phone = phone;
        if (avatar !== undefined) user.avatar = avatar;

        await user.save();

        // Return updated user data
        const userData = user.toPublicJSON();

        res.json({
            success: true,
            message: 'Profile updated successfully',
            user: userData
        });

    } catch (error) {
        console.error('Profile update error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error updating profile',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   POST /api/auth/discord/link
 * @desc    Link Discord account to user
 * @access  Private
 */
router.post('/discord/link', async (req, res) => {
    try {
        if (!req.userId) {
            return res.status(401).json({
                success: false,
                message: 'Authentication required'
            });
        }

        const { discordId, discordUsername, discordAvatar } = req.body;

        if (!discordId || !discordUsername) {
            return res.status(400).json({
                success: false,
                message: 'Discord ID and username are required'
            });
        }

        // Check if Discord ID is already linked to another account
        const existingUser = await User.findByDiscordId(discordId);
        if (existingUser && existingUser._id.toString() !== req.userId) {
            return res.status(400).json({
                success: false,
                message: 'This Discord account is already linked to another user'
            });
        }

        const user = await User.findById(req.userId);
        
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        // Update Discord information
        user.discordId = discordId;
        user.discordUsername = discordUsername;
        if (discordAvatar) user.discordAvatar = discordAvatar;

        await user.save();

        // Return updated user data
        const userData = user.toPublicJSON();

        res.json({
            success: true,
            message: 'Discord account linked successfully',
            user: userData
        });

    } catch (error) {
        console.error('Discord link error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error linking Discord account',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   POST /api/auth/discord/unlink
 * @desc    Unlink Discord account from user
 * @access  Private
 */
router.post('/discord/unlink', async (req, res) => {
    try {
        if (!req.userId) {
            return res.status(401).json({
                success: false,
                message: 'Authentication required'
            });
        }

        const user = await User.findById(req.userId);
        
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        // Remove Discord information
        user.discordId = undefined;
        user.discordUsername = undefined;
        user.discordAvatar = undefined;

        await user.save();

        // Return updated user data
        const userData = user.toPublicJSON();

        res.json({
            success: true,
            message: 'Discord account unlinked successfully',
            user: userData
        });

    } catch (error) {
        console.error('Discord unlink error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error unlinking Discord account',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

module.exports = router;
