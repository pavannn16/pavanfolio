// Skills, from the current resume. Grouped as the resume groups them; the order inside a group is the order of how much each is used.
export type Group = { name: string; note: string; items: string[] }
export const groups: Group[] = [
  { name: 'Models', note: 'Where the work starts', items: ['PyTorch', 'TensorFlow', 'Hugging Face Transformers', 'scikit-learn', 'Multimodal fusion', 'Uncertainty and label-distribution learning', 'VLM and LLM fine-tuning', 'Agentic pipelines', 'Prompt engineering'] },
  { name: 'Making them fast', note: 'Where it has to hold up', items: ['CUDA kernels', 'TensorRT', 'ONNX', 'TFLite, INT8 and FP16', 'Quantization, GPTQ and NF4', 'FastAPI', 'Docker'] },
  { name: 'Languages', note: 'What it is written in', items: ['Python', 'C and C++', 'Java', 'SQL'] },
  { name: 'Research method', note: 'How it is checked', items: ['Ablation studies', 'Statistical testing, p-values and Cohen’s d', 'Cross-validation', 'Patient-grouped cross-validation', 'Latency and benchmark evaluation'] },
  { name: 'Running it', note: 'How it stays up', items: ['AWS, EC2 and S3', 'GitHub Actions', 'pytest', 'Git', 'SciPy', 'Matplotlib'] },
]
