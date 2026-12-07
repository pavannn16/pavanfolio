// The four projects (details from the v1 portfolio and the current resume), set up for the Work layouts. Domains in sentence case, years without dashes.
export type Project = { k: string; title: string; sub: string; domain: string; year: string; big: string; bigLabel: string; metrics: string[]; desc: string; tags: string; link?: string; badge?: string; fig: string; pic: string; ar: number; pos: string; focus: string }
export const projects: Project[] = [
  { k: 'tmdf', title: 'TMDF-Net', sub: 'Tri-Modal Dirichlet Fusion Network', domain: 'Clinical AI, EEG classification', year: '2025 to 2026', big: '0.255', bigLabel: 'KL divergence on held-out patients',
    metrics: ['39,946 expert-labelled windows, 1,063 patients, patient-grouped five-fold', 'Macro-AUROC 0.953; HMS online test KL 0.2369 public, 0.2755 private'],
    desc: 'A tri-modal Transformer (TinyViT-21M, ResNet-34d, Conv1D-BiGRU) fusing a spectrogram, a waveform image and raw EEG across six cross-modal layers to classify harmful brain activity. It learns from the disagreement between experts with a Dirichlet-Multinomial objective instead of hiding it, and its uncertainty tracks where the experts disagree (Spearman 0.68).',
    tags: 'PyTorch, TinyViT, BiGRU, cross-modal Transformer', fig: 'Spectrograms and raw EEG of a lateral periodic discharge', pic: '/art/work/fig-tmdf.webp', ar: 1500 / 819, pos: '38% 50%', focus: '52% 36%' },
  { k: 'smq', title: 'SMQ', sub: 'Scale Metadata Quantization', domain: 'LLM inference, quantization', year: 'Oct 2025 to Mar 2026', big: '52%', bigLabel: 'less memory than BF16',
    metrics: ['No quality loss on ARC-Challenge, HellaSwag and LAMBADA', 'An 18-test CUDA int4 kernel, honestly measured: 172 ms/token against NF4’s 60'],
    desc: 'W4 int4 weights with E5Mx mini-float per-group scales on Phi-3.5-mini. The finding: mantissa precision (0 to 5 bits) has no effect on latency, so the scales compress 2x at no runtime cost. Verified with lm-eval on an A100.',
    tags: 'CUDA, INT4, Phi-3.5-mini, A100, lm-eval', fig: 'A silicon wafer, the hardware SMQ is built to fit a larger model onto', pic: '/art/work/fig-smq.webp', ar: 1500 / 843, pos: '50% 50%', focus: '84% 14%' },
  { k: 'asl', title: 'ASL Transformer', sub: 'Landmark-aware spatio-temporal Transformer', domain: 'Computer vision, sign language', year: '2023 to 2025', big: '98.3%', bigLabel: 'top-1 accuracy on 250 signs',
    metrics: ['112 FPS on a Jetson Orin Nano, INT8 and TFLite', 'A FastAPI service handling 1,000 requests a second at 110 ms p95'],
    desc: 'A spatio-temporal Transformer on MediaPipe skeletal keypoints for isolated ASL recognition across a 250-class, 250k-video corpus, compressed for the edge and served as a production microservice with over 85% test coverage.',
    tags: 'PyTorch, TFLite, MediaPipe, FastAPI, Jetson Orin', link: 'https://doi.org/10.1007/978-981-96-4536-7_24', badge: 'Springer ADCIS 2024, first author', fig: 'Hand shapes and keypoints from the Isolated Sign Language Recognition benchmark', pic: '/art/work/fig-asl.webp', ar: 2, pos: '58% 50%', focus: '40% 52%' },
  { k: 'bio', title: 'Bioacoustics Monitor', sub: 'Bioacoustic species monitoring', domain: 'Audio ML, biodiversity', year: '2024', big: '84.2%', bigLabel: 'accuracy across 264 species',
    metrics: ['16,900 recordings from Kenya (BirdCLEF 2023)', 'Beats EfficientNetV2s (83.4%) and ResNet-50 (83.3%)'],
    desc: 'EfficientNet-B1 fine-tuned on Mel spectrograms, with an end-to-end audio pipeline: five-second overlapping windows, STFT with 128 Mel bins, and stratified splits that keep the severe class imbalance honest.',
    tags: 'EfficientNet-B1, Mel spectrograms, TensorFlow, BirdCLEF', link: 'https://doi.org/10.1109/ICDSNS62112.2024.10691115', badge: 'IEEE ICDSNS 2024, co-author', fig: 'A singing wren, the kind of call the model learns to name', pic: '/art/work/fig-bio.webp', ar: 1500 / 999, pos: '30% 50%', focus: '64% 24%' },
]
