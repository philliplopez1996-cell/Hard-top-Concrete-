/* Everything you may want to tune lives here.
   All times are progress through an intro: 0 = first frame, 1 = last frame. */
window.HTC = {
  // the number and address shown on the page. An empty phone number is left out everywhere.
  phone: '',
  email: 'concretepourestimate@gmail.com',
  preview: false,          // true: the form sends nothing and says so

  frames: 97,
  autoStart: 0.055,        // on load the scene eases from 0 to here by itself
  autoMs: 2600,
  follow: 0.12,            // seconds the picture lags behind the scroll (higher = softer)
  concurrency: 3,          // files at the same time
  windowEach: 10,          // decoded frames kept on each side of the current one
  maxDpr: 2,

  // the Play button: [seconds, progress]. It walks through these points at an even pace
  // between them; more seconds between two points = slower there.
  intros: {
    pour: {
      play: [[0, 0], [1.6, 0.10], [6.6, 0.46], [10.4, 0.70], [15, 0.93], [16, 1]],
      path: 'f/p3',
      dense: { d: 66, m: 66 },   // the first 66 of the 96 steps have an extra picture half way
      fit: 'cover',
      focus: { d: [0.5, 0.5], m: [0.5, 0.5] },
      // over these times the picture eases from filling the screen to showing all of it, so the
      // pressed logo is never cut off; clean slab from its edges fills what is left
      settle: {
        d: { from: 0.735, to: 0.84, focus: [0.5, 0] },
        m: { from: 0.70, to: 0.81, focus: [0.5, 0] }
      },
      // colour of the interface over the picture: dark picture until here, pale after
      tone: [[0, 'dark'], [0.80, 'pale']],
      beats: {
        open:   { in: null,           out: [0.085, 0.135] },
        work:   { in: [0.165, 0.215], out: [0.40, 0.45] },
        screed: { in: 'screed',       out: [0.705, 0.745] },
        close:  { in: [0.925, 0.975], out: null }
      },
      // The screed's line on the picture while it crosses: [progress, x1, y1, x2, y2],
      // its two ends as fractions of the frame. Computed from the 3D scene's camera; only
      // change it if the render changes.
      screed: {
        d: [
          [0.5, 1.462, 0.979, 1.022, 0.311],
          [0.525, 1.166, 0.98, 0.903, 0.297],
          [0.55, 0.893, 0.965, 0.78, 0.274],
          [0.575, 0.656, 0.949, 0.657, 0.248],
          [0.6, 0.454, 0.939, 0.536, 0.223],
          [0.625, 0.279, 0.937, 0.418, 0.2],
          [0.65, 0.121, 0.942, 0.3, 0.179],
          [0.675, -0.028, 0.953, 0.181, 0.16],
          [0.7, -0.173, 0.965, 0.057, 0.139]
        ],
        m: [
          [0.5, 0.933, 0.165, -0.049, 0.173],
          [0.525, 0.972, 0.202, -0.096, 0.214],
          [0.55, 1.029, 0.256, -0.136, 0.271],
          [0.575, 1.101, 0.337, -0.172, 0.355],
          [0.6, 1.181, 0.451, -0.209, 0.472],
          [0.625, 1.263, 0.607, -0.25, 0.631],
          [0.65, 1.343, 0.808, -0.297, 0.834],
          [0.675, 1.416, 1.055, -0.349, 1.085],
          [0.7, 1.48, 1.346, -0.399, 1.378]
        ]
      }
    }
  }
};
