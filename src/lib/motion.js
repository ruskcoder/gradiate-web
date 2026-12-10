// Shared list motion, matching --ease-smooth in assets/css/motion.css.

export const EASE_SMOOTH = [0.22, 1, 0.36, 1]

/** Parent of a staggered list: each child starts a beat after the previous. */
export const staggerList = {
  hidden: {},
  show: { transition: { staggerChildren: 0.035 } },
}

/** A list item rising a few px into place. */
export const staggerItem = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.34, ease: EASE_SMOOTH } },
}
