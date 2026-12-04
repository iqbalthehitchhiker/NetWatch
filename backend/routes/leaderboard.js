import { Router } from 'express';
import { getLeaderboard } from '../db.js';
import { requireStudent } from '../middleware/auth.js';

const router = Router();

router.get('/', requireStudent, (req, res) => {
  const lessonId = typeof req.query.lesson === 'string' && req.query.lesson !== 'overall'
    ? req.query.lesson : null;
  const sort = req.query.sort === 'speed' ? 'speed' : 'score';
  const rows = getLeaderboard({ lessonId, sort });
  res.json(rows.map((r, i) => ({
    rank: i + 1,
    displayName: r.displayName,
    score: r.score,
    durationSeconds: r.durationSeconds,
    ...(lessonId ? {} : { lessonsDone: r.lessonsDone, avgScore: r.avgScore }),
  })));
});

export default router;
