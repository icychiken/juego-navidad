/** Drawn jockey heads (24×24 SVG markup), so they look the same on every device and in the race textures. */
export type HeadKind = 'reindeer' | 'elf' | 'snowman' | 'caganer' | 'penguin' | 'ginger';

const EYES = (y = 13.5, c = '#2b1d14') => `<circle cx="9.3" cy="${y}" r="1.15" fill="${c}"/><circle cx="14.7" cy="${y}" r="1.15" fill="${c}"/><circle cx="9.7" cy="${y - 0.4}" r="0.35" fill="#fff"/><circle cx="15.1" cy="${y - 0.4}" r="0.35" fill="#fff"/>`;
const SMILE = (y = 17, c = '#2b1d14') => `<path d="M9.4 ${y} Q12 ${y + 2.4} 14.6 ${y}" stroke="${c}" stroke-width="1.1" fill="none" stroke-linecap="round"/>`;

export const HEADS: Record<HeadKind, string> = {
  reindeer:
    '<path d="M7 7 L4.5 1.5 M5.7 4.4 L2.6 3.6 M6.2 5.6 L4 6.6 M17 7 L19.5 1.5 M18.3 4.4 L21.4 3.6 M17.8 5.6 L20 6.6" stroke="#8a5a2b" stroke-width="1.5" stroke-linecap="round" fill="none"/>'
    + '<ellipse cx="5" cy="10.5" rx="2.6" ry="1.4" fill="#8f5a33" transform="rotate(-25 5 10.5)"/><ellipse cx="19" cy="10.5" rx="2.6" ry="1.4" fill="#8f5a33" transform="rotate(25 19 10.5)"/>'
    + '<ellipse cx="12" cy="13.5" rx="7" ry="7.6" fill="#9a6338"/><ellipse cx="12" cy="17.6" rx="4.6" ry="3.6" fill="#e2c19b"/>'
    + EYES(12.4) + '<circle cx="12" cy="15.6" r="2.1" fill="#e5484d"/><circle cx="11.3" cy="15" r="0.6" fill="#fff" opacity="0.8"/>' + SMILE(18.6),
  elf:
    '<ellipse cx="12" cy="14.5" rx="6.6" ry="6.8" fill="#f1c9a0"/>'
    + '<path d="M5.6 13 L1.8 10.4 L5.8 15.6Z M18.4 13 L22.2 10.4 L18.2 15.6Z" fill="#eab98a"/>'
    + '<path d="M5 11.5 Q6 7.5 12 7 Q18 7.5 19 11.5 Q16.5 9.6 12 9.6 Q7.5 9.6 5 11.5Z" fill="#f2c14e"/>'
    + '<path d="M5.2 10 Q8 2.6 17 1.4 Q14 4.2 18.8 10 Q12 8.2 5.2 10Z" fill="#30a46c"/><path d="M5 10.2 Q12 8 19 10.2 L19 11.4 Q12 9.4 5 11.4Z" fill="#c8323b"/><circle cx="17.2" cy="1.6" r="1.4" fill="#f2c14e"/>'
    + EYES(14.2) + '<circle cx="8" cy="16.6" r="1.1" fill="#ef8a8a" opacity="0.7"/><circle cx="16" cy="16.6" r="1.1" fill="#ef8a8a" opacity="0.7"/>' + SMILE(17.6),
  snowman:
    '<circle cx="12" cy="14.6" r="7.6" fill="#fbfbfb"/><circle cx="12" cy="14.6" r="7.6" fill="none" stroke="#c9d6e3" stroke-width="0.8"/>'
    + '<rect x="6" y="6.4" width="12" height="1.8" rx="0.6" fill="#1d1d22"/><rect x="8" y="0.8" width="8" height="6.2" rx="0.8" fill="#1d1d22"/><rect x="8" y="4.6" width="8" height="1.4" fill="#c8323b"/>'
    + '<circle cx="9.3" cy="12.6" r="1.1" fill="#1d1d22"/><circle cx="14.7" cy="12.6" r="1.1" fill="#1d1d22"/>'
    + '<path d="M12 14 L18.2 15.4 L12 16.2Z" fill="#f76b15"/>'
    + '<circle cx="8.8" cy="18" r="0.6" fill="#1d1d22"/><circle cx="10.6" cy="19" r="0.6" fill="#1d1d22"/><circle cx="12.6" cy="19.3" r="0.6" fill="#1d1d22"/><circle cx="14.6" cy="18.8" r="0.6" fill="#1d1d22"/>',
  caganer:
    '<circle cx="12" cy="14" r="8" fill="#f1c27d"/><path d="M4.5 11 Q6 3 15 3.5 Q20 4 21 9 Q14 8 4.5 11Z" fill="#c8323b"/><circle cx="21" cy="9.5" r="1.6" fill="#c8323b"/>'
    + EYES(14) + SMILE(17.5),
  penguin:
    '<ellipse cx="12" cy="13" rx="8" ry="8.6" fill="#1f2430"/><path d="M12 8.6 Q6 8.8 5.8 14.4 Q6.4 20.6 12 20.8 Q17.6 20.6 18.2 14.4 Q18 8.8 12 8.6Z M12 8.6 L12 11" fill="#fbfbfb"/>'
    + '<circle cx="9.4" cy="12.8" r="1.2" fill="#1f2430"/><circle cx="14.6" cy="12.8" r="1.2" fill="#1f2430"/><circle cx="9.8" cy="12.4" r="0.4" fill="#fff"/><circle cx="15" cy="12.4" r="0.4" fill="#fff"/>'
    + '<path d="M9.8 15 Q12 14 14.2 15 Q12 18 9.8 15Z" fill="#f5a524"/><circle cx="7.6" cy="16.2" r="1" fill="#ef8a8a" opacity="0.6"/><circle cx="16.4" cy="16.2" r="1" fill="#ef8a8a" opacity="0.6"/>',
  ginger:
    '<circle cx="12" cy="12" r="9.5" fill="#b5651d"/><path d="M4.4 9 Q12 6.2 19.6 9" stroke="#fbf6ec" stroke-width="1" fill="none" stroke-dasharray="1.4 1.2"/>'
    + '<circle cx="8.8" cy="11" r="1.3" fill="#fbf6ec"/><circle cx="15.2" cy="11" r="1.3" fill="#fbf6ec"/><path d="M7.5 14.6 Q12 19 16.5 14.6" stroke="#fbf6ec" stroke-width="1.6" fill="none" stroke-linecap="round"/><circle cx="12" cy="4.6" r="1" fill="#e5484d"/>',
};
