import { useEffect } from 'react';
import { motion } from 'motion/react';
import type { Game } from '../../logic/types';
import { sfx } from '../../lib/sound';

/** Big notice before a question for the youngest of each pair (R1, step LITTLE_STEP). The host's
 *  panel moves on to the question by itself after 6 s; the bar shows that wait. */
export function LittleNotice({ g }: { g: Game }) {
  useEffect(() => {
    sfx.sting();
    const id = setTimeout(() => sfx.bell(), 450);
    return () => clearTimeout(id);
  }, [g.item]);
  return (
    <div className="center fill" style={{ gap: '2.2vh', textAlign: 'center' }}>
      <motion.div style={{ fontSize: '11em', lineHeight: 1 }} aria-hidden
        initial={{ scale: 0, rotate: -25 }} animate={{ scale: [0, 1.15, 1], rotate: [-25, 8, 0], y: [0, 0, -12, 0] }}
        transition={{ duration: 1.1, times: [0, 0.6, 1], y: { duration: 1.4, repeat: Infinity, repeatDelay: 0.4, delay: 1.1 } }}>
        🧒
      </motion.div>
      <motion.h1 className="display gold" style={{ fontSize: '4.6em', margin: 0 }}
        initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 13, delay: 0.25 }}>
        ¡Pregunta del peque!
      </motion.h1>
      <motion.p style={{ fontSize: '1.9em', margin: 0, fontWeight: 700 }}
        initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.7 }}>
        Contesta el más joven de cada pareja
      </motion.p>
      <motion.p className="sub" style={{ fontSize: '1.2em', margin: 0 }}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 }}>
        The youngest in each pair answers
      </motion.p>
      <motion.p className="muted" style={{ fontSize: '1.3em', margin: '1vh 0 0' }}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.4 }}>
        📱 Pasadle el móvil
      </motion.p>
      <div style={{ width: '40vw', height: '1.2vh', borderRadius: 99, background: 'rgba(255,255,255,0.15)', overflow: 'hidden', marginTop: '2vh' }}>
        <motion.div style={{ height: '100%', background: 'var(--gold)', transformOrigin: 'left' }}
          initial={{ scaleX: 1 }} animate={{ scaleX: 0 }} transition={{ duration: 6, ease: 'linear' }} />
      </div>
    </div>
  );
}
