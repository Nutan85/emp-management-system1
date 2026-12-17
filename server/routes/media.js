import { Router } from 'express';
import { getMedia } from '../utils/mediaStore.js';

const router = Router();

// Public media serving — ids are unguessable ObjectIds, matching the
// previous unauthenticated /uploads/* behavior for <img>/<audio>/<video> tags.
router.get('/:id', async (req, res, next) => {
  try {
    const media = await getMedia(req.params.id);
    if (!media) return res.status(404).json({ message: 'File not found' });
    const safeName = String(media.originalName || 'file').replace(/[^\w.\- ()]/g, '_');
    res.setHeader('Content-Type', media.contentType);
    if (media.size) res.setHeader('Content-Length', media.size);
    res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(safeName)}`);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    media.stream.on('error', () => {
      if (!res.headersSent) res.status(404).end();
      else res.end();
    });
    media.stream.pipe(res);
  } catch (error) {
    next(error);
  }
});

export default router;
