const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const { verifyToken, requireAdmin } = require('../middleware/auth');

// Helper to get all models
const getModels = () => {
  return mongoose.modelNames().map(name => {
    const model = mongoose.model(name);
    const paths = {};
    model.schema.eachPath((pathname, schematype) => {
      paths[pathname] = {
        type: schematype.instance,
        required: !!schematype.options.required,
        default: schematype.options.default
      };
    });
    return { name, paths };
  });
};

// Get all models and their schemas
router.get('/schema', verifyToken, requireAdmin, (req, res) => {
  try {
    const schemas = getModels();
    res.json({ success: true, schemas });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET all documents for a model
router.get('/:model', verifyToken, requireAdmin, async (req, res) => {
  try {
    const modelName = req.params.model;
    if (!mongoose.modelNames().includes(modelName)) {
      return res.status(404).json({ success: false, message: 'Model not found' });
    }
    const Model = mongoose.model(modelName);
    const docs = await Model.find().sort({ createdAt: -1 }).limit(100);
    res.json({ success: true, data: docs });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET single document
router.get('/:model/:id', verifyToken, requireAdmin, async (req, res) => {
  try {
    const Model = mongoose.model(req.params.model);
    const doc = await Model.findById(req.params.id);
    res.json({ success: true, data: doc });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST new document
router.post('/:model', verifyToken, requireAdmin, async (req, res) => {
  try {
    const Model = mongoose.model(req.params.model);
    const doc = new Model(req.body);
    await doc.save();
    res.json({ success: true, data: doc });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// PUT update document
router.put('/:model/:id', verifyToken, requireAdmin, async (req, res) => {
  try {
    const Model = mongoose.model(req.params.model);
    const doc = await Model.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    res.json({ success: true, data: doc });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// DELETE document
router.delete('/:model/:id', verifyToken, requireAdmin, async (req, res) => {
  try {
    const Model = mongoose.model(req.params.model);
    await Model.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
});

module.exports = router;
