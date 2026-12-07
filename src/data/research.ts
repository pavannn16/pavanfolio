// Research: two papers in print and the two research projects behind the rest of the work. Facts match the project pages and the resume.
export type Paper = { year: string; title: string; venue: string; role: string; finding: string; k: string; doi?: string; cite?: string }
export const inPrint: Paper[] = [
  { year: '2024', title: 'Spatio-temporal Representation Learning for Isolated Sign Language Recognition Using Transformer', venue: 'Springer, Advances in Data-Centric Intelligent Systems (ADCIS 2024)', role: 'First author',
    finding: 'A landmark-aware Transformer reaches 98.3% top-1 accuracy across 250 ASL signs, and runs at 112 FPS on a Jetson Orin Nano.', k: 'asl', doi: 'https://doi.org/10.1007/978-981-96-4536-7_24',
    cite: 'Chauhan, P. et al. “Spatio-temporal Representation Learning for Isolated Sign Language Recognition Using Transformer.” Advances in Data-Centric Intelligent Systems, Springer, 2024.' },
  { year: '2024', title: 'Automated Bird Species Identification Using Deep Learning and Mel Spectrograms', venue: 'IEEE ICDSNS 2024', role: 'Co-author',
    finding: 'EfficientNet-B1 on Mel spectrograms reaches 84.2% across 264 species, ahead of EfficientNetV2-S and ResNet-50.', k: 'bio', doi: 'https://doi.org/10.1109/ICDSNS62112.2024.10691115',
    cite: 'Chauhan, P. et al. “Automated Bird Species Identification Using Deep Learning and Mel Spectrograms.” IEEE ICDSNS, 2024.' },
]
export const projectsRes: Paper[] = [
  { year: '2026', title: 'Tri-Modal Dirichlet Fusion Network', venue: 'Clinical AI, EEG classification', role: 'Research project',
    finding: 'Learning from the disagreement between experts: a pooled KL of 0.255 on held-out patients, a macro-AUROC of 0.953, and uncertainty that follows where the experts disagree.', k: 'tmdf' },
]
