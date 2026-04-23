const express = require('express');
const router = express.Router();
const GuildSettings = require('../models/GuildSettings');
const { verifyToken, requireAdmin } = require('../middleware/auth');

/**
 * Get guild settings
 * GET /api/guild-settings/:guildId
 */
router.get('/:guildId', verifyToken, requireAdmin, async (req, res) => {
    try {
        const { guildId } = req.params;
        
        const settings = await GuildSettings.findByGuildId(guildId);
        if (!settings) {
            // Return default settings if not found
            return res.json({
                guildId,
                ticketLogChannelId: null,
                ticketClosedRoleId: null,
                enableTicketLogging: false,
                enableRoleOnClose: false,
                ticketCategoryId: null,
                staffRoleId: null
            });
        }
        
        res.json(settings);
    } catch (error) {
        console.error('Error fetching guild settings:', error);
        res.status(500).json({ error: 'Failed to fetch guild settings' });
    }
});

/**
 * Update guild settings
 * PUT /api/guild-settings/:guildId
 */
router.put('/:guildId', verifyToken, requireAdmin, async (req, res) => {
    try {
        const { guildId } = req.params;
        const updates = req.body;
        
        // Validate updates
        const allowedUpdates = [
            'ticketLogChannelId',
            'ticketClosedRoleId',
            'enableTicketLogging',
            'enableRoleOnClose',
            'ticketCategoryId',
            'staffRoleId'
        ];
        
        const filteredUpdates = {};
        for (const key of allowedUpdates) {
            if (updates[key] !== undefined) {
                filteredUpdates[key] = updates[key];
            }
        }
        
        // Update settings
        const settings = await GuildSettings.updateSettings(guildId, filteredUpdates);
        
        res.json({
            message: 'Guild settings updated successfully',
            settings
        });
    } catch (error) {
        console.error('Error updating guild settings:', error);
        res.status(500).json({ error: 'Failed to update guild settings' });
    }
});

/**
 * Update ticket log channel
 * PUT /api/guild-settings/:guildId/log-channel
 */
router.put('/:guildId/log-channel', verifyToken, requireAdmin, async (req, res) => {
    try {
        const { guildId } = req.params;
        const { channelId } = req.body;
        
        if (!channelId) {
            return res.status(400).json({ error: 'Channel ID is required' });
        }
        
        const settings = await GuildSettings.getOrCreate(guildId);
        await settings.updateTicketLogChannel(channelId);
        
        res.json({
            message: 'Ticket log channel updated successfully',
            settings
        });
    } catch (error) {
        console.error('Error updating ticket log channel:', error);
        res.status(500).json({ error: 'Failed to update ticket log channel' });
    }
});

/**
 * Update ticket closed role
 * PUT /api/guild-settings/:guildId/closed-role
 */
router.put('/:guildId/closed-role', verifyToken, requireAdmin, async (req, res) => {
    try {
        const { guildId } = req.params;
        const { roleId } = req.body;
        
        if (!roleId) {
            return res.status(400).json({ error: 'Role ID is required' });
        }
        
        const settings = await GuildSettings.getOrCreate(guildId);
        await settings.updateTicketClosedRole(roleId);
        
        res.json({
            message: 'Ticket closed role updated successfully',
            settings
        });
    } catch (error) {
        console.error('Error updating ticket closed role:', error);
        res.status(500).json({ error: 'Failed to update ticket closed role' });
    }
});

/**
 * Disable ticket logging
 * PUT /api/guild-settings/:guildId/disable-logging
 */
router.put('/:guildId/disable-logging', verifyToken, requireAdmin, async (req, res) => {
    try {
        const { guildId } = req.params;
        
        const settings = await GuildSettings.getOrCreate(guildId);
        await settings.disableTicketLogging();
        
        res.json({
            message: 'Ticket logging disabled successfully',
            settings
        });
    } catch (error) {
        console.error('Error disabling ticket logging:', error);
        res.status(500).json({ error: 'Failed to disable ticket logging' });
    }
});

/**
 * Disable role on close
 * PUT /api/guild-settings/:guildId/disable-role
 */
router.put('/:guildId/disable-role', verifyToken, requireAdmin, async (req, res) => {
    try {
        const { guildId } = req.params;
        
        const settings = await GuildSettings.getOrCreate(guildId);
        await settings.disableRoleOnClose();
        
        res.json({
            message: 'Role on close disabled successfully',
            settings
        });
    } catch (error) {
        console.error('Error disabling role on close:', error);
        res.status(500).json({ error: 'Failed to disable role on close' });
    }
});

/**
 * Get all guilds with settings
 * GET /api/guild-settings
 */
router.get('/', verifyToken, requireAdmin, async (req, res) => {
    try {
        const settings = await GuildSettings.find({});
        
        res.json(settings);
    } catch (error) {
        console.error('Error fetching all guild settings:', error);
        res.status(500).json({ error: 'Failed to fetch guild settings' });
    }
});

module.exports = router;
