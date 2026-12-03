/** Class strings used by more than one component. The colour names are defined in `app/globals.css`. */

// --- Behaviour ---

/** The ring drawn for keyboard focus. `outline-hidden` keeps an outline in Windows high-contrast mode. */
export const focusCls = 'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-canvas';
/** The same drawn inside the element, for places that would clip a ring around it. */
export const insetFocusCls = 'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-inset';
const disabledCls = 'disabled:pointer-events-none disabled:opacity-60';

/** On a touch screen, anything tapped is at least 44px high. Mouse screens are unchanged. */
export const tapCls = 'pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center pointer-coarse:justify-center';
/** The same for a field, whose text must also be 16px or an iPhone zooms in when it gets the focus. */
const touchFieldCls = 'pointer-coarse:min-h-11 pointer-coarse:text-base';

// --- Fields ---

/** A field without a width or padding. */
export const controlCls = `rounded-md border border-line-control bg-surface text-sm text-fg transition-colors placeholder:text-fg-muted enabled:hover:border-focus focus:border-focus ${focusCls} ${disabledCls} ${touchFieldCls}`;
export const inputCls = `w-full px-3 py-2 ${controlCls}`;
/** A dropdown shown as a coloured chip. Add a tone from `toneCls`. */
export const chipSelectCls = `border-0 text-xs font-medium transition enabled:hover:ring-1 enabled:hover:ring-line-control disabled:pointer-events-none ${focusCls} ${touchFieldCls}`;

// --- Buttons and links ---

const buttonCls = `rounded-md text-sm transition-colors ${focusCls} ${disabledCls} ${tapCls}`;
export const primaryBtn = `bg-primary px-4 py-2 font-medium text-on-primary shadow-sm hover:bg-primary-hover active:shadow-inner ${buttonCls}`;
/** Outlined with an inner ring, so it is no taller than a button without an outline. */
export const secondaryBtn = `bg-surface px-4 py-2 font-medium text-fg inset-ring inset-ring-line-control hover:bg-secondary active:bg-secondary-hover ${buttonCls}`;
export const quietBtn = `px-4 py-2 text-fg-soft hover:bg-secondary hover:text-fg active:bg-secondary-hover ${buttonCls}`;
/** Confirms a deletion. */
export const dangerBtn = `bg-danger px-4 py-2 font-medium text-surface shadow-sm hover:bg-danger/90 active:shadow-inner ${buttonCls}`;
/** The previous and next arrows beside a date or month. */
export const arrowBtn = `border border-line-control bg-surface px-3 py-1.5 text-fg-soft hover:bg-secondary hover:text-fg active:bg-secondary-hover pointer-coarse:min-w-11 ${buttonCls}`;
/** Text that acts as a link. */
export const linkBtn = `font-medium text-primary-fg underline-offset-2 hover:underline ${buttonCls}`;

/**
 * An icon button for an action beside a list row. With a mouse it is the icon alone, and the name appears in a tooltip on hover
 * and keyboard focus. On a touch screen, which has no hover, the name is written beside the icon and is 44px high.
 */
export const actionBtn = `group relative inline-flex size-8 items-center justify-center rounded-md text-sm transition-colors pointer-coarse:size-auto pointer-coarse:min-h-11 pointer-coarse:min-w-11 pointer-coarse:gap-1.5 pointer-coarse:px-2 ${focusCls} ${disabledCls}`;
export const actionTone = {
  normal: 'text-fg-soft hover:bg-secondary hover:text-primary-fg active:bg-secondary-hover',
  /** Quiet until pointed at or focused. */
  danger: 'text-fg-muted hover:bg-danger-soft hover:text-danger focus-visible:text-danger active:bg-danger-soft',
} as const;
/** The name shown above an action button: the page colours swapped, so it reads in light and dark. */
export const tooltipCls = 'pointer-events-none absolute bottom-full left-1/2 z-20 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-md bg-fg px-2 py-1 text-xs font-medium text-canvas opacity-0 shadow-pop transition-opacity group-hover:opacity-100 group-hover:delay-300 group-focus-visible:opacity-100 pointer-coarse:hidden forced-colors:border';

// --- Surfaces and messages ---

export const surfaceCls = 'rounded-lg border border-line bg-surface shadow-card';
/** Page and section headings use the serif face. */
export const headingCls = 'font-display font-semibold tracking-tight text-fg';
/** A grey block that stands in for content while it loads. It sits still under reduced motion (see `globals.css`). */
export const skeletonCls = 'animate-pulse rounded-md bg-secondary-hover';
export const listCls = `divide-y divide-line ${surfaceCls}`;
export const errorCls = 'text-sm text-danger';
export const pillCls = 'inline-block rounded-full px-2 py-0.5 text-xs font-medium';
/** A soft fill with its matching text colour. */
export const toneCls = {
  primary: 'bg-primary-soft text-primary-fg',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  neutral: 'bg-secondary text-fg-soft',
  chamber: 'bg-chamber-soft text-chamber-fg',
} as const;

// --- Dialogs ---

/** The frame of a dialog. `dvh` follows a phone browser's toolbars; a short screen gives up the top gap. */
export const overlayCls = 'animate-fade fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-[10dvh] [@media(max-height:500px)]:pt-2';
export const panelCls = 'animate-rise max-h-[85dvh] w-full max-w-lg space-y-4 overflow-auto rounded-xl border border-line bg-surface p-5 shadow-pop [@media(max-height:500px)]:max-h-[calc(100dvh-1.5rem)]';
