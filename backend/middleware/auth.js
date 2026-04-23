// Authentication middleware
const jwt = require('jsonwebtoken');
const User = require('../models/User');

/**
 * Verify JWT token middleware
 */
const verifyToken = (req, res, next) => {
    // Get token from header
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
            success: false,
            message: 'Access denied. No token provided.'
        });
    }
    
    const token = authHeader.split(' ')[1];
    
    try {
        // Verify token
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'ascendance-secret-key');
        req.userId = decoded.userId;
        req.userRole = decoded.role;
        next();
    } catch (error) {
        return res.status(401).json({
            success: false,
            message: 'Invalid or expired token.'
        });
    }
};

/**
 * Check if user has required role
 */
const requireRole = (...roles) => {
    return (req, res, next) => {
        if (!req.userRole) {
            return res.status(401).json({
                success: false,
                message: 'Authentication required.'
            });
        }
        
        if (!roles.includes(req.userRole)) {
            return res.status(403).json({
                success: false,
                message: `Access denied. Required role: ${roles.join(' or ')}`
            });
        }
        
        next();
    };
};

/**
 * Check if user is admin
 */
const requireAdmin = requireRole('admin');

/**
 * Check if user is support staff or admin
 */
const requireSupport = requireRole('service_provider', 'admin');

/**
 * Check if user is service provider or admin (customers are in separate Customer model)
 */
const requireStaff = requireRole('service_provider', 'admin');

/**
 * Get user from token (optional authentication)
 */
const optionalAuth = async (req, res, next) => {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        req.user = null;
        return next();
    }
    
    const token = authHeader.split(' ')[1];
    
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'ascendance-secret-key');
        req.userId = decoded.userId;
        req.userRole = decoded.role;
        
        // Fetch user from database
        const user = await User.findById(req.userId);
        if (user) {
            req.user = user.toPublicJSON();
        } else {
            req.user = null;
        }
    } catch (error) {
        req.user = null;
    }
    
    next();
};

/**
 * Generate JWT token
 */
const generateToken = (user) => {
    const payload = {
        userId: user._id,
        email: user.email,
        role: user.role,
        username: user.username
    };
    
    return jwt.sign(
        payload,
        process.env.JWT_SECRET || 'ascendance-secret-key',
        { expiresIn: '7d' } // Token expires in 7 days
    );
};

/**
 * Generate refresh token
 */
const generateRefreshToken = (user) => {
    const payload = {
        userId: user._id,
        tokenType: 'refresh'
    };
    
    return jwt.sign(
        payload,
        process.env.JWT_REFRESH_SECRET || 'ascendance-refresh-secret-key',
        { expiresIn: '30d' } // Refresh token expires in 30 days
    );
};

/**
 * Verify refresh token
 */
const verifyRefreshToken = (token) => {
    try {
        return jwt.verify(token, process.env.JWT_REFRESH_SECRET || 'ascendance-refresh-secret-key');
    } catch (error) {
        return null;
    }
};

/**
 * Rate limiting middleware (simplified)
 */
const rateLimit = (windowMs = 15 * 60 * 1000, max = 100) => {
    const requests = new Map();
    
    return (req, res, next) => {
        const ip = req.ip || req.connection.remoteAddress;
        const now = Date.now();
        
        if (!requests.has(ip)) {
            requests.set(ip, []);
        }
        
        const windowStart = now - windowMs;
        const userRequests = requests.get(ip).filter(time => time > windowStart);
        
        if (userRequests.length >= max) {
            return res.status(429).json({
                success: false,
                message: 'Too many requests. Please try again later.'
            });
        }
        
        userRequests.push(now);
        requests.set(ip, userRequests);
        
        // Clean up old requests periodically
        if (Math.random() < 0.01) { // 1% chance to clean up
            for (const [key, times] of requests.entries()) {
                const validTimes = times.filter(time => time > windowStart);
                if (validTimes.length === 0) {
                    requests.delete(key);
                } else {
                    requests.set(key, validTimes);
                }
            }
        }
        
        next();
    };
};

module.exports = {
    verifyToken,
    requireRole,
    requireAdmin,
    requireSupport,
    requireStaff,
    optionalAuth,
    generateToken,
    generateRefreshToken,
    verifyRefreshToken,
    rateLimit
};
