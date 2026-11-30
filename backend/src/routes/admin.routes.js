const express = require('express');
const mongoose = require('mongoose');

const User = require('../models/User');
const Report = require('../models/Report');
const Blacklist = require('../models/Blacklist');
const { authMiddleware, adminOnly } = require('../middlewares/auth');

const router = express.Router();

router.use(authMiddleware, adminOnly);

router.get('/overview', async (req, res, next) => {
  try {
    const [flaggedUsers, recentReports, blacklist] = await Promise.all([
      User.find({ reportCount: { $gt: 0 } })
        .select('username role reportCount isFlagged createdAt')
        .sort({ reportCount: -1, updatedAt: -1 })
        .limit(50)
        .lean(),
      Report.find({})
        .populate('reporterId', 'username')
        .populate('reportedUserId', 'username reportCount isFlagged')
        .populate('evidenceMessageIds', 'content type imageUrl extractedLinks qrData createdAt')
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
      Blacklist.find({})
        .sort({ reportCount: -1, updatedAt: -1 })
        .lean(),
    ]);

    return res.status(200).json({ flaggedUsers, recentReports, blacklist });
  } catch (err) {
    return next(err);
  }
});

router.patch('/blacklist/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Mã mục Blacklist không hợp lệ.', code: 'INVALID_BLACKLIST_ID' });
    }

    const { status } = req.body ?? {};
    if (!['confirmed', 'dismissed'].includes(status)) {
      return res.status(400).json({ message: 'Trạng thái cập nhật không hợp lệ.', code: 'INVALID_STATUS' });
    }

    const updated = await Blacklist.findByIdAndUpdate(
      id,
      { $set: { status } },
      { new: true }
    );
    if (!updated) {
      return res.status(404).json({ message: 'Không tìm thấy mục Blacklist.', code: 'BLACKLIST_NOT_FOUND' });
    }

    if (updated.type === 'user') {
      const flagValue = status === 'confirmed';
      if (mongoose.isValidObjectId(updated.value)) {
        await User.findByIdAndUpdate(updated.value, { $set: { isFlagged: flagValue } });
      } else {
        await User.findOneAndUpdate(
          { usernameLower: String(updated.value).trim().toLowerCase() },
          { $set: { isFlagged: flagValue } }
        );
      }
    }

    return res.status(200).json(updated);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
