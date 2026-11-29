// The wreck: the Argo's hull broken in two on the water, with cracks, splash drops and a rock behind it.
// Decoration only: the panel's words say what happened. Under reduced motion it is simply this still picture.
export function WreckScene() {
  return (
    <svg className="wreck-scene" viewBox="0 0 96 56" aria-hidden="true" focusable="false">
      <path className="wreck-rock" d="M60 40 L68 14 L78 8 L90 22 L94 40 Z" />
      <path className="wreck-hull" d="M10 30 C10 30 12 38 18 41 L42 41 L38 30 Z" />
      <path className="wreck-hull" d="M46 33 L66 36 C64 41 58 44 52 44 L46 44 Z" transform="rotate(-8 56 38)" />
      <path className="wreck-crack" d="M42 28 L39 34 L44 37 L40 44" />
      <path className="wreck-mast" d="M24 30 L30 8 M30 8 L40 12" />
      <path className="wreck-splash" d="M44 24 L42 16 M48 26 L50 14 M52 28 L58 20 M38 26 L32 19" />
      <circle className="wreck-drop" cx="42" cy="14" r="1.6" />
      <circle className="wreck-drop" cx="50" cy="12" r="1.6" />
      <circle className="wreck-drop" cx="59" cy="18" r="1.6" />
      <path className="wreck-wave" d="M2 46 Q10 41 18 46 T34 46 T50 46 T66 46 T82 46 T94 46" />
      <path className="wreck-wave" d="M2 52 Q10 47 18 52 T34 52 T50 52 T66 52 T82 52 T94 52" />
    </svg>
  );
}
