// Database connection for Ascendance Platform
const mongoose = require('mongoose');

let isConnected = false;
let connectionPromise = null;

/**
 * Connect to MongoDB database
 */
async function connectToDatabase() {
    if (isConnected) {
        console.log('✅ Using existing database connection');
        return mongoose.connection;
    }
    
    // If connection is already in progress, wait for it
    if (connectionPromise) {
        return connectionPromise;
    }
    
    connectionPromise = (async () => {
        try {
            const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/ascendance';
            
            console.log('🔌 Connecting to MongoDB...');
            
            await mongoose.connect(MONGODB_URI, {
                serverSelectionTimeoutMS: 5000,
                socketTimeoutMS: 45000,
            });
            
            isConnected = true;
            console.log('✅ MongoDB connected successfully');
            
            // Set up connection event handlers
            mongoose.connection.on('error', (err) => {
                console.error('❌ MongoDB connection error:', err);
                isConnected = false;
            });
            
            mongoose.connection.on('disconnected', () => {
                console.log('⚠️ MongoDB disconnected');
                isConnected = false;
            });
            
            mongoose.connection.on('reconnected', () => {
                console.log('✅ MongoDB reconnected');
                isConnected = true;
            });
            
            return mongoose.connection;
            
        } catch (error) {
            console.error('❌ Failed to connect to MongoDB:', error);
            isConnected = false;
            connectionPromise = null;
            throw error;
        }
    })();
    
    return connectionPromise;
}

/**
 * Disconnect from MongoDB database
 */
async function disconnectFromDatabase() {
    try {
        if (mongoose.connection.readyState !== 0) {
            await mongoose.connection.close();
            console.log('✅ MongoDB connection closed');
            isConnected = false;
            connectionPromise = null;
        }
    } catch (error) {
        console.error('❌ Error closing MongoDB connection:', error);
        throw error;
    }
}

/**
 * Check database connection status
 */
function getConnectionStatus() {
    return {
        isConnected: isConnected,
        readyState: mongoose.connection.readyState,
        readyStateText: getReadyStateText(mongoose.connection.readyState),
        host: mongoose.connection.host,
        name: mongoose.connection.name,
        models: Object.keys(mongoose.connection.models)
    };
}

/**
 * Convert readyState number to text
 */
function getReadyStateText(state) {
    switch (state) {
        case 0: return 'disconnected';
        case 1: return 'connected';
        case 2: return 'connecting';
        case 3: return 'disconnecting';
        default: return 'unknown';
    }
}

/**
 * Health check for database
 */
async function healthCheck() {
    try {
        if (!isConnected || mongoose.connection.readyState !== 1) {
            return {
                status: 'unhealthy',
                message: 'Database not connected',
                details: getConnectionStatus()
            };
        }
        
        // Try to ping the database
        await mongoose.connection.db.admin().ping();
        
        return {
            status: 'healthy',
            message: 'Database connection is active',
            details: getConnectionStatus()
        };
        
    } catch (error) {
        return {
            status: 'unhealthy',
            message: 'Database ping failed',
            error: error.message,
            details: getConnectionStatus()
        };
    }
}

/**
 * Clear all data from database (for testing only)
 */
async function clearDatabase() {
    if (process.env.NODE_ENV !== 'test') {
        throw new Error('clearDatabase can only be used in test environment');
    }
    
    try {
        const collections = mongoose.connection.collections;
        
        for (const key in collections) {
            await collections[key].deleteMany({});
        }
        
        console.log('✅ Database cleared successfully');
        return true;
        
    } catch (error) {
        console.error('❌ Error clearing database:', error);
        throw error;
    }
}

/**
 * Initialize database with sample data (for development)
 */
async function initializeSampleData() {
    if (process.env.NODE_ENV !== 'development') {
        console.log('⚠️ Sample data initialization only available in development mode');
        return;
    }
    
    try {
        const User = require('../models/User');
        const Ticket = require('../models/Ticket');
        const Invoice = require('../models/Invoice');
        const Payment = require('../models/Payment');
        
        // Check if sample data already exists
        const userCount = await User.countDocuments();
        
        if (userCount > 0) {
            console.log('📊 Sample data already exists');
            return;
        }
        
        console.log('📝 Initializing sample data...');
        
        // Create sample admin user
        const adminUser = new User({
            email: 'admin@ascendance.com',
            username: 'admin',
            password: 'admin123', // In production, this would be hashed
            firstName: 'System',
            lastName: 'Administrator',
            role: 'admin',
            isVerified: true,
            emailVerified: true
        });
        
        await adminUser.save();
        
        // Create sample support user
        const supportUser = new User({
            email: 'support@ascendance.com',
            username: 'support',
            password: 'support123',
            firstName: 'Support',
            lastName: 'Agent',
            role: 'support',
            isVerified: true,
            emailVerified: true
        });
        
        await supportUser.save();
        
        // Create sample customer user
        const customerUser = new User({
            email: 'customer@example.com',
            username: 'customer',
            password: 'customer123',
            firstName: 'John',
            lastName: 'Doe',
            role: 'customer',
            isVerified: true,
            emailVerified: true
        });
        
        await customerUser.save();
        
        console.log('✅ Sample users created');
        console.log('📊 Sample data initialization complete');
        
    } catch (error) {
        console.error('❌ Error initializing sample data:', error);
    }
}

module.exports = {
    connectToDatabase,
    disconnectFromDatabase,
    getConnectionStatus,
    healthCheck,
    clearDatabase,
    initializeSampleData,
    mongoose
};
