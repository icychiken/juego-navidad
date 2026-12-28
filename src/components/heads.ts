/** Drawn jockey heads (24×24 SVG markup), so they look the same on every device and in the race textures. */
export type HeadKind = 'reindeer' | 'elf' | 'snowman' | 'caganer' | 'penguin' | 'ginger'
  // Familion with friends
  | 'robot' | 'cat' | 'frog' | 'alien' | 'panda';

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
  robot:
    '<path d="M12 5 L12 1.8" stroke="#6d7a8c" stroke-width="1.4"/><circle cx="12" cy="1.9" r="1.5" fill="#e5484d"/>'
    + '<rect x="1.8" y="10.4" width="3" height="6" rx="1.2" fill="#6d7a8c"/><rect x="19.2" y="10.4" width="3" height="6" rx="1.2" fill="#6d7a8c"/>'
    + '<rect x="4" y="5" width="16" height="16.4" rx="4" fill="#b9c5d3"/><rect x="6" y="8.4" width="12" height="6.4" rx="2.6" fill="#1d2633"/>'
    + '<circle cx="9.4" cy="11.6" r="1.6" fill="#5ee6ff"/><circle cx="14.6" cy="11.6" r="1.6" fill="#5ee6ff"/>'
    + '<path d="M8.6 18 H15.4 M10.3 17 V19 M12 17 V19 M13.7 17 V19" stroke="#6d7a8c" stroke-width="1" stroke-linecap="round"/>',
  cat:
    '<path d="M4.6 12 L4.4 2.8 L10.4 6.6Z M19.4 12 L19.6 2.8 L13.6 6.6Z" fill="#f0913a"/><path d="M6 9 L5.8 5 L8.8 7Z M18 9 L18.2 5 L15.2 7Z" fill="#f7b7a8"/>'
    + '<ellipse cx="12" cy="13.8" rx="8.2" ry="7.4" fill="#f0913a"/><path d="M12 6.6 V9.6 M9.4 7 L9.8 9.2 M14.6 7 L14.2 9.2" stroke="#c96a1c" stroke-width="1.2" stroke-linecap="round"/>'
    + '<ellipse cx="12" cy="17.2" rx="4" ry="2.9" fill="#fdf1e2"/><ellipse cx="8.8" cy="13" rx="1.6" ry="1.9" fill="#c9f07a"/><ellipse cx="15.2" cy="13" rx="1.6" ry="1.9" fill="#c9f07a"/><ellipse cx="8.8" cy="13" rx="0.6" ry="1.6" fill="#1d1410"/><ellipse cx="15.2" cy="13" rx="0.6" ry="1.6" fill="#1d1410"/>'
    + '<path d="M10.9 15.4 H13.1 L12 16.7Z" fill="#e5708a"/><path d="M12 16.7 Q11 18.6 9.6 17.8 M12 16.7 Q13 18.6 14.4 17.8" stroke="#7a3d12" stroke-width="0.8" fill="none" stroke-linecap="round"/>'
    + '<path d="M6.8 16.4 L2.2 15.6 M6.8 17.6 L2.6 18.6 M17.2 16.4 L21.8 15.6 M17.2 17.6 L21.4 18.6" stroke="#fdf1e2" stroke-width="0.6" stroke-linecap="round"/>',
  frog:
    '<circle cx="6.8" cy="7" r="4" fill="#4fae4a"/><circle cx="17.2" cy="7" r="4" fill="#4fae4a"/><ellipse cx="12" cy="14.2" rx="9.4" ry="7.4" fill="#4fae4a"/><ellipse cx="12" cy="18" rx="6.4" ry="3.4" fill="#d8f0a8"/>'
    + '<circle cx="6.8" cy="6.8" r="2.6" fill="#fff"/><circle cx="17.2" cy="6.8" r="2.6" fill="#fff"/><circle cx="7.2" cy="7" r="1.3" fill="#17210f"/><circle cx="16.8" cy="7" r="1.3" fill="#17210f"/>'
    + '<path d="M5 14.2 Q12 19.4 19 14.2" stroke="#1f5a24" stroke-width="1.3" fill="none" stroke-linecap="round"/><circle cx="10.8" cy="12.2" r="0.5" fill="#1f5a24"/><circle cx="13.2" cy="12.2" r="0.5" fill="#1f5a24"/>',
  alien:
    '<path d="M8.6 5 L6.6 1.6 M15.4 5 L17.4 1.6" stroke="#7cc94f" stroke-width="1.2" stroke-linecap="round"/><circle cx="6.5" cy="1.8" r="1.3" fill="#f5b83d"/><circle cx="17.5" cy="1.8" r="1.3" fill="#f5b83d"/>'
    + '<path d="M12 3.6 C19 3.6 21 8.4 20 12.6 C19 17 15 22 12 22 C9 22 5 17 4 12.6 C3 8.4 5 3.6 12 3.6Z" fill="#9be36a"/>'
    + '<ellipse cx="8.4" cy="12.2" rx="3" ry="2.1" fill="#16141f" transform="rotate(32 8.4 12.2)"/><ellipse cx="15.6" cy="12.2" rx="3" ry="2.1" fill="#16141f" transform="rotate(-32 15.6 12.2)"/>'
    + '<circle cx="7.6" cy="11.2" r="0.6" fill="#fff"/><circle cx="14.8" cy="11.6" r="0.6" fill="#fff"/><path d="M10.2 18.2 Q12 19.6 13.8 18.2" stroke="#3b7a22" stroke-width="1" fill="none" stroke-linecap="round"/>',
  panda:
    '<circle cx="5" cy="5.6" r="3.4" fill="#23232b"/><circle cx="19" cy="5.6" r="3.4" fill="#23232b"/><ellipse cx="12" cy="13" rx="9" ry="8.4" fill="#fbfbfb"/>'
    + '<ellipse cx="8.2" cy="12.4" rx="2.4" ry="3" fill="#23232b" transform="rotate(28 8.2 12.4)"/><ellipse cx="15.8" cy="12.4" rx="2.4" ry="3" fill="#23232b" transform="rotate(-28 15.8 12.4)"/>'
    + '<circle cx="8.8" cy="12" r="1" fill="#fff"/><circle cx="15.2" cy="12" r="1" fill="#fff"/><ellipse cx="12" cy="15.8" rx="1.4" ry="1" fill="#23232b"/>' + SMILE(17.6),
};
