// Ticket routes for web platform
const express = require('express');
const router = express.Router();
const Ticket = require('../models/Ticket');
const User = require('../models/User');
const { verifyToken, requireSupport, requireAdmin, optionalAuth } = require('../middleware/auth');

/**
 * @route   GET /api/tickets
 * @desc    Get tickets (with filters)
 * @access  Private (Support/Admin can see all, users see their own)
 */
router.get('/', verifyToken, async (req, res) => {
    try {
        const { status, category, limit = 50, page = 1 } = req.query;
        const skip = (page - 1) * limit;
        
        // Build query based on user role
        let query = {};
        
        if (req.userRole === 'admin' || req.userRole === 'support') {
            // Admin/Support can see all tickets
            if (status) query.status = status;
            if (category) query.category = category;
        } else {
            // Regular users can only see their own tickets
            // First, try to find user by Discord ID
            const user = await User.findById(req.userId);
            
            if (user && user.discordId) {
                // User has Discord linked, get tickets by Discord ID
                query.discordUserId = user.discordId;
            } else {
                // User doesn't have Discord linked, get tickets by web user ID
                query.userId = req.userId;
            }
            
            if (status) query.status = status;
            if (category) query.category = category;
        }
        
        // Get tickets with pagination
        const tickets = await Ticket.find(query)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(parseInt(limit))
            .populate('userId', 'username email firstName lastName');
        
        // Get total count for pagination
        const total = await Ticket.countDocuments(query);
        
        res.json({
            success: true,
            tickets,
            pagination: {
                total,
                page: parseInt(page),
                limit: parseInt(limit),
                pages: Math.ceil(total / limit)
            }
        });
        
    } catch (error) {
        console.error('Get tickets error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching tickets',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   GET /api/tickets/:id
 * @desc    Get ticket by ID
 * @access  Private (Owner, Support, or Admin)
 */
router.get('/:id', verifyToken, async (req, res) => {
    try {
        let ticket = await Ticket.findByTicketId(req.params.id)
            .populate('userId', 'username email firstName lastName');
            
        if (!ticket && req.params.id.match(/^[0-9a-fA-F]{24}$/)) {
            // Fallback to checking by MongoDB _id
            ticket = await Ticket.findById(req.params.id)
                .populate('userId', 'username email firstName lastName');
        }
        
        if (!ticket) {
            return res.status(404).json({
                success: false,
                message: 'Ticket not found'
            });
        }
        
        // Check permissions
        let user = null;
        if (req.userId !== 'dev-admin-id') {
            user = await User.findById(req.userId);
        }
        
        const isOwner = (user && user.discordId === ticket.discordUserId) || 
                       (ticket.userId && ticket.userId.toString() === req.userId);
        const isStaff = req.userRole === 'admin' || req.userRole === 'support';
        
        if (!isOwner && !isStaff) {
            return res.status(403).json({
                success: false,
                message: 'Access denied. You can only view your own tickets.'
            });
        }
        
        res.json({
            success: true,
            ticket
        });
        
    } catch (error) {
        console.error('Get ticket error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching ticket',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   POST /api/tickets
 * @desc    Create a new ticket (web platform)
 * @access  Private
 */
router.post('/', verifyToken, async (req, res) => {
    try {
        const { title, description, category = 'other' } = req.body;
        
        if (!title || !description) {
            return res.status(400).json({
                success: false,
                message: 'Title and description are required'
            });
        }
        
        // Get user information
        const user = await User.findById(req.userId);
        
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        
        // Generate ticket ID
        const ticketId = `WEB-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
        
        // Create ticket
        const ticket = new Ticket({
            ticketId,
            guildId: 'web-platform', // Special guild ID for web tickets
            channelId: null, // No Discord channel for web tickets
            userId: user._id,
            discordUserId: user.discordId || null,
            discordUsername: user.discordUsername || user.username,
            category,
            title,
            description,
            status: 'open'
        });
        
        await ticket.save();
        
        // Populate user data
        await ticket.populate('userId', 'username email firstName lastName');
        
        res.status(201).json({
            success: true,
            message: 'Ticket created successfully',
            ticket
        });
        
    } catch (error) {
        console.error('Create ticket error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error creating ticket',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   PUT /api/tickets/:id/status
 * @desc    Update ticket status
 * @access  Private (Support/Admin or ticket owner for closing)
 */
router.put('/:id/status', verifyToken, async (req, res) => {
    try {
        const { status, notesToCustomer, notesForTicket } = req.body;
        
        if (!status || !['open', 'closed', 'resolved', 'pending'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: 'Valid status is required (open, closed, resolved, pending)'
            });
        }
        
        let ticket = await Ticket.findByTicketId(req.params.id);
        if (!ticket && req.params.id.match(/^[0-9a-fA-F]{24}$/)) {
            ticket = await Ticket.findById(req.params.id);
        }
        
        if (!ticket) {
            return res.status(404).json({
                success: false,
                message: 'Ticket not found'
            });
        }
        
        // Check permissions
        let user = null;
        if (req.userId !== 'dev-admin-id') {
            user = await User.findById(req.userId);
        }
        const isOwner = (user && user.discordId === ticket.discordUserId) || 
                       (ticket.userId && ticket.userId.toString() === req.userId);
        const isStaff = req.userRole === 'admin' || req.userRole === 'support';
        
        // Only staff can reopen tickets or change to pending/resolved
        if (status !== 'closed' && !isStaff) {
            return res.status(403).json({
                success: false,
                message: 'Only support staff can change ticket to this status'
            });
        }
        
        // Only owner or staff can close tickets
        if (status === 'closed' && !isOwner && !isStaff) {
            return res.status(403).json({
                success: false,
                message: 'Only ticket owner or support staff can close tickets'
            });
        }
        
        // Note: Discord bot close flow has been removed per user request
        // Discord tickets will be marked as closed in the database but Discord channels remain open
        // To close Discord channels, use the Discord bot directly or implement a separate confirmation flow
        
        // Update ticket
        ticket.status = status;
        
        if (status === 'closed') {
            ticket.closedAt = new Date();
            
            // Save notes if provided
            if (notesToCustomer !== undefined) {
                ticket.notesToCustomer = notesToCustomer;
            }
            if (notesForTicket !== undefined) {
                ticket.notesForTicket = notesForTicket;
            }
        } else if (status === 'open' && ticket.closedAt) {
            ticket.closedAt = null;
        }
        
        ticket.lastActivity = new Date();
        await ticket.save();
        
        // Populate user data
        await ticket.populate('userId', 'username email firstName lastName');
        
        res.json({
            success: true,
            message: `Ticket status updated to ${status}`,
            ticket
        });
        
    } catch (error) {
        console.error('Update ticket status error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error updating ticket status',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   PUT /api/tickets/:id/assign
 * @desc    Assign ticket to staff member
 * @access  Private (Support/Admin only)
 */
router.put('/:id/assign', verifyToken, requireSupport, async (req, res) => {
    try {
        const { staffId } = req.body;
        
        if (!staffId) {
            return res.status(400).json({
                success: false,
                message: 'Staff ID is required'
            });
        }
        
        let ticket = await Ticket.findByTicketId(req.params.id);
        if (!ticket && req.params.id.match(/^[0-9a-fA-F]{24}$/)) {
            ticket = await Ticket.findById(req.params.id);
        }
        
        if (!ticket) {
            return res.status(404).json({
                success: false,
                message: 'Ticket not found'
            });
        }
        
        // Get staff user
        const staffUser = await User.findById(staffId);
        
        if (!staffUser || (staffUser.role !== 'support' && staffUser.role !== 'admin')) {
            return res.status(400).json({
                success: false,
                message: 'Invalid staff user'
            });
        }
        
        // Update ticket assignment
        ticket.assignedTo = staffUser.discordId || staffUser._id.toString();
        ticket.assignedUsername = staffUser.discordUsername || staffUser.username;
        ticket.lastActivity = new Date();
        
        await ticket.save();
        
        // Populate user data
        await ticket.populate('userId', 'username email firstName lastName');
        
        res.json({
            success: true,
            message: `Ticket assigned to ${staffUser.username}`,
            ticket
        });
        
    } catch (error) {
        console.error('Assign ticket error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error assigning ticket',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   GET /api/tickets/stats/overview
 * @desc    Get ticket statistics overview
 * @access  Private (Support/Admin only)
 */
router.get('/stats/overview', verifyToken, requireSupport, async (req, res) => {
    try {
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        
        // Get statistics
        const [
            totalTickets,
            openTickets,
            closedTickets,
            ticketsLast30Days,
            ticketsByCategory
        ] = await Promise.all([
            Ticket.countDocuments(),
            Ticket.countDocuments({ status: 'open' }),
            Ticket.countDocuments({ status: 'closed' }),
            Ticket.countDocuments({ createdAt: { $gte: thirtyDaysAgo } }),
            Ticket.aggregate([
                { $group: { _id: '$category', count: { $sum: 1 } } },
                { $sort: { count: -1 } }
            ])
        ]);
        
        // Calculate average resolution time (for closed tickets)
        const closedTicketsWithTime = await Ticket.find({ 
            status: 'closed', 
            closedAt: { $exists: true },
            createdAt: { $exists: true }
        }).limit(100);
        
        let totalResolutionTime = 0;
        let resolvedCount = 0;
        
        closedTicketsWithTime.forEach(ticket => {
            if (ticket.createdAt && ticket.closedAt) {
                const resolutionTime = ticket.closedAt - ticket.createdAt;
                totalResolutionTime += resolutionTime;
                resolvedCount++;
            }
        });
        
        const avgResolutionTime = resolvedCount > 0 ? totalResolutionTime / resolvedCount : 0;
        
        res.json({
            success: true,
            stats: {
                total: totalTickets,
                open: openTickets,
                closed: closedTickets,
                last30Days: ticketsLast30Days,
                byCategory: ticketsByCategory,
                avgResolutionTime: Math.round(avgResolutionTime / (1000 * 60 * 60 * 24)), // Convert to days
                resolutionRate: totalTickets > 0 ? (closedTickets / totalTickets) * 100 : 0
            }
        });
        
    } catch (error) {
        console.error('Get ticket stats error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching ticket statistics',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   POST /api/tickets/:id/close-discord-channel
 * @desc    Close Discord channel for a ticket
 * @access  Private (Support/Admin only)
 */
router.post('/:id/close-discord-channel', verifyToken, requireSupport, async (req, res) => {
    try {
        let ticket = await Ticket.findByTicketId(req.params.id);
        if (!ticket && req.params.id.match(/^[0-9a-fA-F]{24}$/)) {
            ticket = await Ticket.findById(req.params.id);
        }
        
        if (!ticket) {
            return res.status(404).json({
                success: false,
                message: 'Ticket not found'
            });
        }
        
        // Check if this is a Discord ticket
        if (ticket.guildId === 'web-platform' || !ticket.channelId) {
            return res.status(400).json({
                success: false,
                message: 'This is not a Discord ticket or has no Discord channel'
            });
        }
        
        // Check if ticket is already closed
        if (ticket.status !== 'closed') {
            return res.status(400).json({
                success: false,
                message: 'Ticket must be closed before deleting Discord channel'
            });
        }
        
        // Import Discord bot client
        const { client } = require('../discord/bot');
        
        if (!client || !client.ticketManager) {
            return res.status(500).json({
                success: false,
                message: 'Discord bot is not available'
            });
        }
        
        // Get the user who is closing the channel (from web platform)
        const user = await User.findById(req.userId);
        const closerId = user?.discordId || 'web-platform-admin';
        
        // Close the Discord channel via bot
        await client.ticketManager.closeTicket(ticket.ticketId, closerId);
        
        // Update ticket to mark Discord channel as closed
        ticket.discordChannelClosed = true;
        ticket.lastActivity = new Date();
        await ticket.save();
        
        // Also update ticket status to closed if it's not already
        if (ticket.status !== 'closed') {
            ticket.status = 'closed';
            ticket.closedAt = new Date();
            await ticket.save();
        }
        
        res.json({
            success: true,
            message: `Discord channel for ticket ${ticket.ticketId} has been closed`,
            ticket
        });
        
    } catch (error) {
        console.error('Error closing Discord channel:', error);
        res.status(500).json({
            success: false,
            message: 'Error closing Discord channel',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   PUT /api/tickets/:id/category
 * @desc    Update ticket category
 * @access  Private (Admin only)
 */
router.put('/:id/category', verifyToken, requireAdmin, async (req, res) => {
    try {
        const { category } = req.body;
        
        if (!category) {
            return res.status(400).json({
                success: false,
                message: 'Category is required'
            });
        }
        
        let ticket = await Ticket.findByTicketId(req.params.id);
        if (!ticket && req.params.id.match(/^[0-9a-fA-F]{24}$/)) {
            ticket = await Ticket.findById(req.params.id);
        }
        
        if (!ticket) {
            return res.status(404).json({
                success: false,
                message: 'Ticket not found'
            });
        }
        
        const oldCategory = ticket.category;
        
        // Update ticket category in database
        ticket.category = category;
        ticket.lastActivity = new Date();
        
        await ticket.save();
        
        // Update Discord message if this is a Discord ticket (not web-platform)
        if (ticket.guildId !== 'web-platform' && ticket.channelId) {
            try {
                // Import Discord bot client
                const { client } = require('../discord/bot');
                
                if (client && client.ticketManager) {
                    // Use the new updateTicketCategory method
                    await client.ticketManager.updateTicketCategory(ticket.ticketId, category);
                }
            } catch (discordError) {
                console.error('Error updating Discord message for category change:', discordError);
                // Don't fail the API request if Discord update fails
                // The category is already updated in the database
            }
        }
        
        // Populate user data
        await ticket.populate('userId', 'username email firstName lastName');
        
        res.json({
            success: true,
            message: `Ticket category updated from ${oldCategory} to ${category}`,
            ticket
        });
        
    } catch (error) {
        console.error('Update ticket category error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error updating ticket category',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

module.exports = router;
