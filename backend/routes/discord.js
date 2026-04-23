// Discord integration routes for web platform
const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Ticket = require('../models/Ticket');
const { verifyToken, requireAdmin } = require('../middleware/auth');

/**
 * @route   GET /api/discord/tickets
 * @desc    Get Discord tickets for current user
 * @access  Private
 */
router.get('/tickets', verifyToken, async (req, res) => {
    try {
        const user = await User.findById(req.userId);
        
        if (!user || !user.discordId) {
            return res.json({
                success: true,
                tickets: [],
                message: 'No Discord account linked'
            });
        }
        
        // Get Discord tickets for this user
        const tickets = await Ticket.find({ 
            discordUserId: user.discordId,
            guildId: { $ne: 'web-platform' } // Exclude web platform tickets
        }).sort({ createdAt: -1 });
        
        res.json({
            success: true,
            tickets
        });
        
    } catch (error) {
        console.error('Get Discord tickets error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching Discord tickets',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   GET /api/discord/tickets/:id
 * @desc    Get Discord ticket by ID
 * @access  Private
 */
router.get('/tickets/:id', verifyToken, async (req, res) => {
    try {
        const user = await User.findById(req.userId);
        
        if (!user || !user.discordId) {
            return res.status(400).json({
                success: false,
                message: 'No Discord account linked'
            });
        }
        
        const ticket = await Ticket.findByTicketId(req.params.id);
        
        if (!ticket) {
            return res.status(404).json({
                success: false,
                message: 'Ticket not found'
            });
        }
        
        // Check if ticket belongs to user
        if (ticket.discordUserId !== user.discordId) {
            return res.status(403).json({
                success: false,
                message: 'Access denied. This ticket does not belong to you.'
            });
        }
        
        res.json({
            success: true,
            ticket
        });
        
    } catch (error) {
        console.error('Get Discord ticket error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching Discord ticket',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   POST /api/discord/tickets
 * @desc    Create a Discord ticket from web platform
 * @access  Private
 */
router.post('/tickets', verifyToken, async (req, res) => {
    try {
        const { title, description, category = 'other' } = req.body;
        
        if (!title || !description) {
            return res.status(400).json({
                success: false,
                message: 'Title and description are required'
            });
        }
        
        const user = await User.findById(req.userId);
        
        if (!user || !user.discordId) {
            return res.status(400).json({
                success: false,
                message: 'No Discord account linked. Please link your Discord account first.'
            });
        }
        
        // Note: In a real implementation, this would call the Discord bot API
        // For now, we'll create a ticket record that can be synced later
        
        // Generate ticket ID
        const ticketId = `DISCORD-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
        
        // Create ticket record (will be synced with Discord when bot is online)
        const ticket = new Ticket({
            ticketId,
            guildId: 'pending-sync', // Will be updated when synced with Discord
            channelId: null, // Will be updated when synced with Discord
            userId: user._id,
            discordUserId: user.discordId,
            discordUsername: user.discordUsername || user.username,
            category,
            title,
            description,
            status: 'pending_sync', // Special status for tickets waiting Discord sync
            syncStatus: 'pending'
        });
        
        await ticket.save();
        
        res.status(201).json({
            success: true,
            message: 'Discord ticket created. It will be synced when the Discord bot is online.',
            ticket,
            note: 'The actual Discord channel will be created when the bot syncs this ticket.'
        });
        
    } catch (error) {
        console.error('Create Discord ticket error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error creating Discord ticket',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   GET /api/discord/link-status
 * @desc    Get Discord account link status
 * @access  Private
 */
router.get('/link-status', verifyToken, async (req, res) => {
    try {
        const user = await User.findById(req.userId);
        
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        
        const isLinked = !!user.discordId;
        
        res.json({
            success: true,
            isLinked,
            discordInfo: isLinked ? {
                discordId: user.discordId,
                discordUsername: user.discordUsername,
                discordAvatar: user.discordAvatar
            } : null
        });
        
    } catch (error) {
        console.error('Get Discord link status error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching Discord link status',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   GET /api/discord/sync-status
 * @desc    Get Discord sync status for pending tickets
 * @access  Private
 */
router.get('/sync-status', verifyToken, async (req, res) => {
    try {
        const user = await User.findById(req.userId);
        
        if (!user || !user.discordId) {
            return res.json({
                success: true,
                pendingTickets: 0,
                syncedTickets: 0,
                message: 'No Discord account linked'
            });
        }
        
        // Get pending sync tickets
        const pendingTickets = await Ticket.countDocuments({
            discordUserId: user.discordId,
            syncStatus: 'pending'
        });
        
        // Get successfully synced tickets
        const syncedTickets = await Ticket.countDocuments({
            discordUserId: user.discordId,
            syncStatus: 'completed'
        });
        
        res.json({
            success: true,
            pendingTickets,
            syncedTickets,
            totalTickets: pendingTickets + syncedTickets
        });
        
    } catch (error) {
        console.error('Get Discord sync status error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching Discord sync status',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   GET /api/discord/members/search
 * @desc    Search Discord members across all connected guilds
 * @access  Private (Support/Admin)
 */
router.get('/members/search', verifyToken, async (req, res) => {
    try {
        const { q } = req.query;
        if (!q || q.length < 2) {
            return res.json({ success: true, members: [] });
        }

        const { client } = require('../discord/bot');
        if (!client || !client.isReady()) {
            return res.status(503).json({ success: false, message: 'Discord bot is not currently connected.' });
        }

        const searchResults = [];
        
        // Loop through all guilds the bot is in
        for (const [guildId, guild] of client.guilds.cache) {
            try {
                // Fetch members matching the query string
                const members = await guild.members.fetch({ query: q, limit: 10 });
                
                members.forEach(member => {
                    // Prevent duplicates if user is in multiple guilds
                    if (!searchResults.some(m => m.id === member.user.id)) {
                        searchResults.push({
                            id: member.user.id,
                            username: member.user.username,
                            displayName: member.displayName,
                            avatarUrl: member.user.displayAvatarURL({ dynamic: true, size: 64 })
                        });
                    }
                });
            } catch (err) {
                console.error(`Failed to fetch members for guild ${guildId}:`, err);
            }
        }
        
        res.json({
            success: true,
            members: searchResults
        });
        
    } catch (error) {
        console.error('Discord members search error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error searching Discord members'
        });
    }
});

/**
 * @route   GET /api/discord/guilds
 * @desc    Get Discord guilds the bot is in (admin only)
 * @access  Private (Admin)
 */
/**
 * @route   GET /api/discord/guilds/:guildId/roles
 * @desc    Get roles for a specific guild (admin only)
 * @access  Private (Admin)
 */
router.get('/guilds/:guildId/roles', verifyToken, requireAdmin, async (req, res) => {
    try {
        const { client } = require('../discord/bot');
        const { guildId } = req.params;

        if (!client || !client.isReady()) {
            return res.json({
                success: false,
                message: 'Discord bot is not connected',
                roles: []
            });
        }

        const guild = client.guilds.cache.get(guildId);
        if (!guild) {
            return res.status(404).json({
                success: false,
                message: 'Guild not found',
                roles: []
            });
        }

        const roles = guild.roles.cache.map(role => ({
            id: role.id,
            name: role.name,
            color: role.hexColor,
            position: role.position
        })).sort((a, b) => b.position - a.position);

        res.json({
            success: true,
            roles
        });

    } catch (error) {
        console.error('Get Discord guild roles error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching Discord guild roles',
            roles: []
        });
    }
});

router.get('/guilds', verifyToken, requireAdmin, async (req, res) => {
    try {
        // Import the Discord client from bot.js
        const { client } = require('../discord/bot');
        
        if (!client || !client.isReady()) {
            return res.json({
                success: false,
                message: 'Discord bot is not connected',
                guilds: []
            });
        }
        
        // Get guilds the bot is in
        const guilds = client.guilds.cache.map(guild => ({
            id: guild.id,
            name: guild.name,
            icon: guild.iconURL({ dynamic: true }),
            memberCount: guild.memberCount,
            ownerId: guild.ownerId
        }));
        
        res.json({
            success: true,
            guilds,
            commands: client.commands?.size || 13
        });
        
    } catch (error) {
        console.error('Get Discord guilds error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching Discord guilds',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined,
            guilds: []
        });
    }
});

module.exports = router;
