// One entry per project. Bilingual fields are [Chinese, English].
// Keep page URLs stable so a case study can be shared directly.
window.portfolioProjects = [
  {
    id: 'vlm',
    date: '2026 H1',
    category: 'Computer Vision',
    page: 'vlm.html',
    architecture: 'vlm.html#method',
    walkthrough: 'vlm.html#walkthrough',
    cover: 'handoff.webp',
    alt: ['两处橙色交点标出跨图传递的坐标提示', 'Two orange points mark the prompts passed to the next image'],
    name: ['VLM 跨图序列化识别', 'Sequential recognition across images'],
    summary: ['一条轮廓跨越多张图时，模型怎么接着画？我把相邻图像的识别结果压缩成坐标提示，并设计校验和回退机制，限制错误传播。', 'How can a model continue a contour across images? I pass a few coordinates from one image to the next and use validation and rollback to contain errors.'],
    tags: [['多模态提示', 'Visual prompting'], ['结构化生成', 'Structured generation'], ['推理系统', 'Inference systems']]
  }
];
