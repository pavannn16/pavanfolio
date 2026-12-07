// Experience, from the v1 portfolio and the current resume. `strong` words are set in the heavier weight.
export type Role = { big: string; bigLabel: string; when: string; role: string; org: string; place: string; points: string[]; tags: string }
export const roles: Role[] = [
  { big: '99.92%', bigLabel: 'normalized text recall, zero generation failures', when: 'Jul 2026 to Present', role: 'Lead Graduate Student Assistant', org: 'ITS Accessibility Services, Cal State LA', place: 'Los Angeles, CA',
    points: [
      'Led a from-scratch **PDF/UA-1 remediation compiler** for the university’s accessibility system: VLM-driven semantic extraction, structure-tree compilation, independent verification (VeraPDF) and graded promotion, replacing a rule-based tagger. It has remediated **11,900+ PDFs (125,000+ pages)** campus-wide.',
      'Chose and tuned a Qwen3 vision-language model as the semantic reading engine after benchmarking alternatives: **99.92% normalized text recall** against native-extractable text and zero generation failures on the evaluation set.',
      'Found defects invisible to the prior system: **119 of 1,693 form widgets** missing spoken names and **628 of 2,702 widgets** with broken accessible names. Owns architecture and technical direction end to end.',
    ], tags: 'VLM fine-tuning, PDF/UA-1, verification systems, PyTorch, FastAPI' },
  { big: '47%', bigLabel: 'faster expert review, 9.1 h to 4.8 h', when: 'Oct 2025 to Jun 2026', role: 'Graduate Student Assistant', org: 'ITS Accessibility Services, Cal State LA', place: 'Los Angeles, CA',
    points: [
      'Built an **agentic crawl-and-triage pipeline** (Scrapy, VeraPDF, pikepdf) scanning **5,573 PDFs across 180+ institutional domains**, with centralized priority scoring and automated Excel, SharePoint and Outlook reporting to content managers.',
      'Fine-tuned a Qwen3 vision-language model for context-aware alt text, lifting throughput **2.4x** and acceptance to **94%** (18% fewer manual edits), and cut ASR caption word error rate to **7.4%**.',
      'Cut expert review turnaround **47%** (9.1 h to 4.8 h) and raised domain-wide accessibility scores by **11 percentage points** across 8 institutional units.',
    ], tags: 'Agentic AI, Qwen3, Scrapy, PDF/UA-1, AWS' },
  { big: '98.3%', bigLabel: 'top-1 accuracy on 250 ASL classes', when: 'Jul 2023 to Apr 2025', role: 'Research Intern', org: 'Charotar University of Science & Technology', place: 'Gujarat, India',
    points: [
      '**98.3% top-1 accuracy** on a 250-class, 250k-video ASL corpus with a landmark-aware spatio-temporal Transformer, published as first author at Springer ADCIS 2024.',
      '**81% top-1** on the Google/Kaggle Isolated Sign Language Recognition benchmark (100k videos), and 20% faster training from an optimized input pipeline.',
      'INT8 and TFLite deployment at **78 FPS on an M1 and 112 FPS on a Jetson Orin Nano**; a FastAPI service sustaining 1,000 requests a second at 110 ms p95, with over 85% pytest coverage.',
    ], tags: 'PyTorch, MediaPipe, TFLite, TensorRT, FastAPI, Jetson Orin' },
]
