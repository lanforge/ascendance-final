const express = require('express');
const router = express.Router();
const TicketCategory = require('../models/TicketCategory');
const TicketPanel = require('../models/TicketPanel');
const { verifyToken: authenticate, requireAdmin, requireSupport } = require('../middleware/auth');
const { client } = require('../discord/bot');

/**
 * @route   GET /api/ticket-categories
 * @desc    Get all ticket categories
 * @access  Public
 */
router.get('/', async (req, res) => {
    try {
        const categories = await TicketCategory.findActiveCategories();
        res.json({
            success: true,
            count: categories.length,
            categories
        });
    } catch (error) {
        console.error('Error fetching ticket categories:', error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

/**
 * @route   GET /api/ticket-categories/all
 * @desc    Get all ticket categories (including inactive)
 * @access  Admin and Service Provider only
 */
router.get('/all', authenticate, requireSupport, async (req, res) => {
    try {
        const categories = await TicketCategory.find().sort({ order: 1, name: 1 });
        res.json({
            success: true,
            count: categories.length,
            categories
        });
    } catch (error) {
        console.error('Error fetching all ticket categories:', error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

/**
 * @route   POST /api/ticket-categories
 * @desc    Create a new ticket category
 * @access  Admin only
 */
router.post('/', authenticate, requireAdmin, async (req, res) => {
    try {
        const { 
            name, 
            description, 
            emoji, 
            buttonStyle, 
            color, 
            order,
            isActive,
            autoGenerateInvoice,
            pricingType,
            oneTimeFee,
            hourlyRate,
            estimatedHours
        } = req.body;
        
        // Validate required fields
        if (!name || !description) {
            return res.status(400).json({
                success: false,
                message: 'Name and description are required'
            });
        }
        
        // Check if category already exists
        const existingCategory = await TicketCategory.findOne({ name });
        if (existingCategory) {
            return res.status(400).json({
                success: false,
                message: 'Category with this name already exists'
            });
        }
        
        // Validate pricing fields
        if ((pricingType === 'one_time' || pricingType === 'per_item') && (!oneTimeFee || oneTimeFee <= 0)) {
            return res.status(400).json({
                success: false,
                message: 'Base fee is required for this pricing type'
            });
        }
        
        if (pricingType === 'hourly' && (!hourlyRate || hourlyRate <= 0)) {
            return res.status(400).json({
                success: false,
                message: 'Hourly rate must be greater than 0 for hourly pricing'
            });
        }
        
        // Create new category
        const category = new TicketCategory({
            name,
            description,
            emoji: emoji || '❓',
            buttonStyle: buttonStyle || 'primary',
            color: color || '#0099ff',
            order: order || 0,
            isActive: isActive !== undefined ? isActive : true,
            autoGenerateInvoice: autoGenerateInvoice || false,
            pricingType: pricingType || 'free',
            oneTimeFee: oneTimeFee || 0,
            hourlyRate: hourlyRate || 0,
            estimatedHours: estimatedHours || 1
        });
        
        await category.save();
        
        // Update all ticket panels with new categories
        try {
            if (client && client.readyAt) {
                const { updateAllTicketPanels } = require('../discord/bot');
                await updateAllTicketPanels('*'); // Update all guilds
            }
        } catch (error) {
            console.error('Failed to update ticket panels:', error);
            // Don't fail the request if panel update fails
        }
        
        res.status(201).json({
            success: true,
            message: 'Ticket category created successfully',
            category
        });
    } catch (error) {
        console.error('Error creating ticket category:', error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

/**
 * @route   PUT /api/ticket-categories/:id
 * @desc    Update a ticket category
 * @access  Admin only
 */
router.put('/:id', authenticate, requireAdmin, async (req, res) => {
    try {
        const { 
            name, 
            description, 
            emoji, 
            buttonStyle, 
            color, 
            order, 
            isActive,
            autoGenerateInvoice,
            pricingType,
            oneTimeFee,
            hourlyRate,
            estimatedHours
        } = req.body;
        
        // Find category
        const category = await TicketCategory.findById(req.params.id);
        if (!category) {
            return res.status(404).json({
                success: false,
                message: 'Category not found'
            });
        }
        
        // Check if name is being changed and if it conflicts with another category
        if (name && name !== category.name) {
            const existingCategory = await TicketCategory.findOne({ name });
            if (existingCategory) {
                return res.status(400).json({
                    success: false,
                    message: 'Category with this name already exists'
                });
            }
            category.name = name;
        }
        
        // Validate pricing fields if being updated
        if (pricingType !== undefined) {
            if ((pricingType === 'one_time' || pricingType === 'per_item') && (!oneTimeFee || oneTimeFee <= 0)) {
                return res.status(400).json({
                    success: false,
                    message: 'Base fee is required for this pricing type'
                });
            }
            
            if (pricingType === 'hourly' && (!hourlyRate || hourlyRate <= 0)) {
                return res.status(400).json({
                    success: false,
                    message: 'Hourly rate must be greater than 0 for hourly pricing'
                });
            }
        }
        
        // Update other fields
        if (description !== undefined) category.description = description;
        if (emoji !== undefined) category.emoji = emoji;
        if (buttonStyle !== undefined) category.buttonStyle = buttonStyle;
        if (color !== undefined) category.color = color;
        if (order !== undefined) category.order = order;
        if (isActive !== undefined) category.isActive = isActive;
        if (autoGenerateInvoice !== undefined) category.autoGenerateInvoice = autoGenerateInvoice;
        if (pricingType !== undefined) category.pricingType = pricingType;
        if (oneTimeFee !== undefined) category.oneTimeFee = oneTimeFee;
        if (hourlyRate !== undefined) category.hourlyRate = hourlyRate;
        if (estimatedHours !== undefined) category.estimatedHours = estimatedHours;
        
        await category.save();
        
        // Update all ticket panels with updated categories
        try {
            if (client && client.readyAt) {
                const { updateAllTicketPanels } = require('../discord/bot');
                await updateAllTicketPanels('*'); // Update all guilds
            }
        } catch (error) {
            console.error('Failed to update ticket panels:', error);
            // Don't fail the request if panel update fails
        }
        
        res.json({
            success: true,
            message: 'Ticket category updated successfully',
            category
        });
    } catch (error) {
        console.error('Error updating ticket category:', error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

/**
 * @route   DELETE /api/ticket-categories/:id
 * @desc    Delete a ticket category
 * @access  Admin only
 */
router.delete('/:id', authenticate, requireAdmin, async (req, res) => {
    try {
        const category = await TicketCategory.findById(req.params.id);
        if (!category) {
            return res.status(404).json({
                success: false,
                message: 'Category not found'
            });
        }
        
        await category.deleteOne();
        
        // Update all ticket panels with removed categories
        try {
            if (client && client.readyAt) {
                const { updateAllTicketPanels } = require('../discord/bot');
                await updateAllTicketPanels('*'); // Update all guilds
            }
        } catch (error) {
            console.error('Failed to update ticket panels:', error);
            // Don't fail the request if panel update fails
        }
        
        res.json({
            success: true,
            message: 'Ticket category deleted successfully'
        });
    } catch (error) {
        console.error('Error deleting ticket category:', error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

/**
 * @route   POST /api/ticket-categories/reorder
 * @desc    Reorder ticket categories
 * @access  Admin only
 */
router.post('/reorder', authenticate, requireAdmin, async (req, res) => {
    try {
        const { order } = req.body; // Array of { id, order } objects
        
        if (!Array.isArray(order)) {
            return res.status(400).json({
                success: false,
                message: 'Order must be an array'
            });
        }
        
        // Update each category's order
        const updatePromises = order.map(item => 
            TicketCategory.findByIdAndUpdate(item.id, { order: item.order }, { new: true })
        );
        
        await Promise.all(updatePromises);
        
        const categories = await TicketCategory.findActiveCategories();
        
        // Update all ticket panels with reordered categories
        try {
            if (client && client.readyAt) {
                const { updateAllTicketPanels } = require('../discord/bot');
                await updateAllTicketPanels('*'); // Update all guilds
            }
        } catch (error) {
            console.error('Failed to update ticket panels:', error);
            // Don't fail the request if panel update fails
        }
        
        res.json({
            success: true,
            message: 'Categories reordered successfully',
            categories
        });
    } catch (error) {
        console.error('Error reordering ticket categories:', error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

module.exports = router;
