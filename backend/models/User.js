// User model for authentication and user management
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
    // User identification
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
    },
    username: {
        type: String,
        required: true,
        unique: true,
        trim: true
    },
    
    // Authentication
    password: {
        type: String,
        required: function() {
            return !this.discordId; // Password not required for Discord OAuth users
        }
    },
    
    // Discord integration (for staff linking to Discord accounts)
    discordId: {
        type: String,
        unique: true,
        sparse: true
    },
    discordUsername: {
        type: String
    },
    discordAvatar: {
        type: String
    },
    
    // User roles and permissions (staff only - customers are in separate Customer model)
    role: {
        type: String,
        enum: ['customer', 'service_provider', 'admin'],
        default: 'customer'
    },
    
    // Profile information
    firstName: {
        type: String,
        trim: true
    },
    lastName: {
        type: String,
        trim: true
    },
    avatar: {
        type: String
    },
    
    // Contact information
    phone: {
        type: String,
        trim: true
    },
    
    // Account status
    isActive: {
        type: Boolean,
        default: true
    },
    isVerified: {
        type: Boolean,
        default: false
    },
    emailVerified: {
        type: Boolean,
        default: false
    },
    
    // Security
    lastLogin: {
        type: Date
    },
    loginAttempts: {
        type: Number,
        default: 0
    },
    lockUntil: {
        type: Date
    },
    
    // Timestamps
    createdAt: {
        type: Date,
        default: Date.now
    },
    updatedAt: {
        type: Date,
        default: Date.now
    }
}, {
    timestamps: true
});

// Indexes
userSchema.index({ email: 1 });
userSchema.index({ discordId: 1 });
userSchema.index({ role: 1 });
userSchema.index({ createdAt: -1 });

// Hash password before saving
userSchema.pre('save', async function() {
    if (this.isModified('password')) {
        try {
            const salt = await bcrypt.genSalt(10);
            this.password = await bcrypt.hash(this.password, salt);
        } catch (error) {
            throw error;
        }
    }
});

// Update updatedAt timestamp
userSchema.pre('save', function() {
    this.updatedAt = new Date();
});

// Compare password method
userSchema.methods.comparePassword = async function(candidatePassword) {
    if (!this.password) return false;
    return await bcrypt.compare(candidatePassword, this.password);
};

// Check if account is locked
userSchema.methods.isLocked = function() {
    return !!(this.lockUntil && this.lockUntil > new Date());
};

// Increment login attempts
userSchema.methods.incLoginAttempts = function() {
    // If we have a previous lock that has expired, restart at 1
    if (this.lockUntil && this.lockUntil < new Date()) {
        return this.updateOne({
            $set: { loginAttempts: 1 },
            $unset: { lockUntil: 1 }
        });
    }
    
    // Otherwise increment
    const updates = { $inc: { loginAttempts: 1 } };
    
    // Lock the account if we've reached max attempts
    if (this.loginAttempts + 1 >= 5 && !this.isLocked()) {
        updates.$set = { lockUntil: new Date(Date.now() + 15 * 60 * 1000) }; // 15 minutes
    }
    
    return this.updateOne(updates);
};

// Reset login attempts on successful login
userSchema.methods.resetLoginAttempts = function() {
    return this.updateOne({
        $set: { loginAttempts: 0 },
        $unset: { lockUntil: 1 }
    });
};

// Static method to find by Discord ID (for staff accounts)
userSchema.statics.findByDiscordId = function(discordId) {
    return this.findOne({ discordId });
};

// Static method to find by email
userSchema.statics.findByEmail = function(email) {
    return this.findOne({ email: email.toLowerCase() });
};

// Static method to find by username
userSchema.statics.findByUsername = function(username) {
    return this.findOne({ username });
};

// Virtual for full name
userSchema.virtual('fullName').get(function() {
    if (this.firstName && this.lastName) {
        return `${this.firstName} ${this.lastName}`;
    }
    return this.username;
});

// Virtual for display name
userSchema.virtual('displayName').get(function() {
    if (this.firstName) {
        return this.firstName;
    }
    return this.username;
});

// Check if user is staff (admin or service_provider)
userSchema.methods.isStaff = function() {
    return this.role === 'admin' || this.role === 'service_provider';
};

// Check if user is customer
userSchema.methods.isCustomer = function() {
    return this.role === 'customer';
};

// Check if user is admin
userSchema.methods.isAdmin = function() {
    return this.role === 'admin';
};

// Method to get public profile (exclude sensitive data)
userSchema.methods.toPublicJSON = function() {
    const userObject = this.toObject();
    
    // Remove sensitive data
    delete userObject.password;
    delete userObject.loginAttempts;
    delete userObject.lockUntil;
    delete userObject.__v;
    
    return userObject;
};

const User = mongoose.model('User', userSchema);

module.exports = User;
