import {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  type ReactNode,
  type ButtonHTMLAttributes,
} from "react";
import {
  motion,
  AnimatePresence,
  useMotionValue,
  useSpring,
} from "framer-motion";
import { Search, X, Check } from "lucide-react";

// ---------------------------------------------------------------------------
// 1. Toggle squash — knob stretches horizontally as it slides, lands round
// ---------------------------------------------------------------------------
export interface SquashSwitchProps {
  id?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  "data-testid"?: string;
}

export function SquashSwitch({
  id,
  checked,
  onCheckedChange,
  disabled,
  "data-testid": testId,
}: SquashSwitchProps) {
  const [stretching, setStretching] = useState(false);

  const handleToggle = () => {
    if (disabled) return;
    setStretching(true);
    onCheckedChange(!checked);
    window.setTimeout(() => setStretching(false), 180);
  };

  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      data-testid={testId}
      onClick={handleToggle}
      className={`relative inline-flex h-6 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50 ${
        checked
          ? "border-primary/60 bg-primary/25 shadow-[0_0_12px_hsl(var(--primary)/0.35)]"
          : "border-border bg-muted"
      }`}
    >
      <motion.span
        layout
        animate={{
          x: checked ? (stretching ? 16 : 24) : 2,
          width: stretching ? 26 : 18,
          scaleY: stretching ? 0.86 : 1,
        }}
        transition={{
          type: "spring",
          stiffness: 520,
          damping: 30,
          mass: 0.7,
        }}
        className={`block h-[18px] rounded-full shadow-sm ${
          checked ? "bg-primary" : "bg-muted-foreground/80"
        }`}
      />
    </button>
  );
}

// ---------------------------------------------------------------------------
// 2. Hold to confirm — fill on press, drain smoothly if released early
// ---------------------------------------------------------------------------
export interface HoldToConfirmButtonProps {
  onConfirm: () => void;
  durationMs?: number;
  disabled?: boolean;
  label: string;
  holdingLabel?: string;
  confirmedLabel?: string;
  icon?: ReactNode;
  className?: string;
  "data-testid"?: string;
}

export function HoldToConfirmButton({
  onConfirm,
  durationMs = 1100,
  disabled,
  label,
  holdingLabel = "Keep holding...",
  confirmedLabel = "Cleared",
  icon,
  className = "",
  "data-testid": testId,
}: HoldToConfirmButtonProps) {
  const [holding, setHolding] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [progress, setProgress] = useState(0);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number | null>(null);

  const cancelHold = () => {
    setHolding(false);
    startRef.current = null;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setProgress(0);
  };

  const startHold = () => {
    if (disabled || confirmed) return;
    setHolding(true);
    startRef.current = performance.now();

    const step = (now: number) => {
      if (startRef.current === null) return;
      const elapsed = now - startRef.current;
      const pct = Math.min(1, elapsed / durationMs);
      setProgress(pct);
      if (pct >= 1) {
        setHolding(false);
        startRef.current = null;
        setConfirmed(true);
        onConfirm();
        window.setTimeout(() => {
          setConfirmed(false);
          setProgress(0);
        }, 900);
        return;
      }
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <button
      type="button"
      disabled={disabled}
      data-testid={testId}
      onPointerDown={startHold}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      onKeyDown={(e) => {
        if ((e.key === " " || e.key === "Enter") && !e.repeat) startHold();
      }}
      onKeyUp={(e) => {
        if (e.key === " " || e.key === "Enter") cancelHold();
      }}
      className={`relative inline-flex h-9 select-none items-center justify-center gap-2 overflow-hidden rounded-md border border-destructive/60 bg-destructive/15 px-4 text-xs font-semibold text-destructive-foreground transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 bg-destructive/80"
        style={{
          width: `${(confirmed ? 1 : progress) * 100}%`,
          transition: holding ? "none" : "width 260ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      />
      <span className="relative z-10 flex items-center gap-2">
        {confirmed ? <Check className="h-3.5 w-3.5" /> : icon}
        <span>{confirmed ? confirmedLabel : holding ? holdingLabel : label}</span>
      </span>
    </button>
  );
}

// ---------------------------------------------------------------------------
// 3. Magnetic button — body leans toward cursor, inner label leans further
// ---------------------------------------------------------------------------
export interface MagneticButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  children: ReactNode;
  strength?: number;
}

export function MagneticButton({
  children,
  strength = 0.28,
  className = "",
  disabled,
  onMouseMove,
  onMouseLeave,
  ...props
}: MagneticButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const bx = useMotionValue(0);
  const by = useMotionValue(0);
  const lx = useMotionValue(0);
  const ly = useMotionValue(0);

  const springCfg = { stiffness: 260, damping: 18, mass: 0.4 };
  const sbx = useSpring(bx, springCfg);
  const sby = useSpring(by, springCfg);
  const slx = useSpring(lx, springCfg);
  const sly = useSpring(ly, springCfg);

  const handleMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    onMouseMove?.(e);
    if (disabled || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    bx.set(dx * strength);
    by.set(dy * strength);
    // Label leans slightly further for tactile parallax
    lx.set(dx * strength * 0.65);
    ly.set(dy * strength * 0.65);
  };

  const handleLeave = (e: React.MouseEvent<HTMLButtonElement>) => {
    onMouseLeave?.(e);
    bx.set(0);
    by.set(0);
    lx.set(0);
    ly.set(0);
  };

  return (
    <motion.button
      ref={ref}
      type={props.type ?? "button"}
      disabled={disabled}
      style={{ x: sbx, y: sby }}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      whileTap={{ scale: 0.96 }}
      className={className}
      {...(props as object)}
    >
      <motion.span
        style={{ x: slx, y: sly }}
        className="inline-flex items-center justify-center gap-2"
      >
        {children}
      </motion.span>
    </motion.button>
  );
}

// ---------------------------------------------------------------------------
// 4. Tab pill glide — front edge moves first, back edge catches up
// ---------------------------------------------------------------------------
export interface TabOption<T extends string> {
  value: T;
  label: string;
}

export interface GlidingTabBarProps<T extends string> {
  tabs: ReadonlyArray<TabOption<T>>;
  value: T;
  onChange: (value: T) => void;
}

export function GlidingTabBar<T extends string>({
  tabs,
  value,
  onChange,
}: GlidingTabBarProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pill, setPill] = useState<{ left: number; width: number }>({
    left: 0,
    width: 0,
  });
  const [direction, setDirection] = useState<"right" | "left">("right");
  const prevLeftRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    const btn = btnRefs.current[value];
    if (!btn) return;
    const nextLeft = btn.offsetLeft;
    const nextWidth = btn.offsetWidth;
    if (prevLeftRef.current !== null && nextLeft !== prevLeftRef.current) {
      setDirection(nextLeft > prevLeftRef.current ? "right" : "left");
    }
    prevLeftRef.current = nextLeft;
    setPill({ left: nextLeft, width: nextWidth });
  }, [value, tabs.length]);

  const rightEdge = pill.left + pill.width;
  // Leading edge snaps fast, trailing edge catches up slightly later
  const fastEase = "240ms cubic-bezier(0.22, 1, 0.36, 1)";
  const slowEase = "380ms cubic-bezier(0.22, 1, 0.36, 1)";

  return (
    <div
      ref={containerRef}
      className="relative inline-flex items-center gap-0.5 rounded-lg border border-border/60 bg-background/70 p-0.5"
    >
      {pill.width > 0 && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0.5 bottom-0.5 rounded-md bg-primary/20 border border-primary/40"
          style={{
            left: pill.left,
            right: containerRef.current
              ? containerRef.current.clientWidth - rightEdge
              : 0,
            transition:
              direction === "right"
                ? `right ${fastEase}, left ${slowEase}`
                : `left ${fastEase}, right ${slowEase}`,
          }}
        />
      )}
      {tabs.map((tab) => {
        const active = tab.value === value;
        return (
          <button
            key={tab.value}
            type="button"
            ref={(el) => {
              btnRefs.current[tab.value] = el;
            }}
            onClick={() => onChange(tab.value)}
            className={`relative z-10 rounded-md px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider transition-colors ${
              active ? "text-primary" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 5. Skeleton handoff — shimmer itself sweeps and reveals content
// ---------------------------------------------------------------------------
export interface SkeletonHandoffProps {
  loading: boolean;
  skeleton: ReactNode;
  children: ReactNode;
}

export function SkeletonHandoff({
  loading,
  skeleton,
  children,
}: SkeletonHandoffProps) {
  return (
    <div className="relative">
      <AnimatePresence mode="sync">
        {loading && (
          <motion.div
            key="skeleton"
            initial={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 0.99 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="relative overflow-hidden rounded-lg"
          >
            {skeleton}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-primary/15 to-transparent"
              style={{ animation: "shimmer-sweep 1.2s ease-in-out infinite" }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {!loading && (
        <motion.div
          key="content"
          initial={{ opacity: 0, clipPath: "inset(0 100% 0 0)" }}
          animate={{ opacity: 1, clipPath: "inset(0 0% 0 0)" }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        >
          {children}
        </motion.div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 6. Button to progress — button morphs into progress bar, then back
// ---------------------------------------------------------------------------
export interface ProgressMorphButtonProps {
  onAction: () => void;
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
  className?: string;
}

export function ProgressMorphButton({
  onAction,
  label,
  icon,
  disabled,
  className = "",
}: ProgressMorphButtonProps) {
  const [phase, setPhase] = useState<"idle" | "progress" | "done">("idle");

  const handleClick = () => {
    if (disabled || phase !== "idle") return;
    setPhase("progress");
    window.setTimeout(() => {
      onAction();
      setPhase("done");
      window.setTimeout(() => setPhase("idle"), 850);
    }, 650);
  };

  return (
    <motion.button
      type="button"
      disabled={disabled}
      onClick={handleClick}
      animate={{
        height: phase === "progress" ? 10 : 36,
        borderRadius: phase === "progress" ? 999 : 6,
      }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className={`relative inline-flex min-w-[164px] items-center justify-center overflow-hidden border px-4 text-xs font-semibold transition-colors disabled:opacity-40 ${
        phase === "done"
          ? "border-secondary/60 bg-secondary/15 text-secondary"
          : "border-border bg-background text-foreground hover:bg-muted/50"
      } ${className}`}
    >
      {phase === "progress" && (
        <motion.span
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.62, ease: [0.22, 1, 0.36, 1] }}
          className="absolute inset-0 origin-left bg-primary"
        />
      )}
      <AnimatePresence mode="wait">
        {phase === "idle" && (
          <motion.span
            key="idle"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="inline-flex items-center gap-2 whitespace-nowrap"
          >
            {icon}
            {label}
          </motion.span>
        )}
        {phase === "done" && (
          <motion.span
            key="done"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Check className="h-3.5 w-3.5" />
            Exported
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

// ---------------------------------------------------------------------------
// 7. Origin-aware menu — expands smoothly from the button you clicked
// ---------------------------------------------------------------------------
export interface OriginAwarePopoverProps {
  open: boolean;
  onClose: () => void;
  origin?: string;
  children: ReactNode;
  className?: string;
}

export function OriginAwarePopover({
  open,
  onClose,
  origin = "top right",
  children,
  className = "",
}: OriginAwarePopoverProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={ref}
          initial={{ opacity: 0, scale: 0.88, y: -4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: -4 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          style={{ transformOrigin: origin }}
          className={`absolute z-40 rounded-xl border border-border bg-popover p-3 shadow-2xl ${className}`}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ---------------------------------------------------------------------------
// 8. Search expand — icon unrolls into field and slides aside
// ---------------------------------------------------------------------------
export interface ExpandableSearchProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export function ExpandableSearch({
  value,
  onChange,
  placeholder = "Filter logs...",
}: ExpandableSearchProps) {
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      const t = window.setTimeout(() => inputRef.current?.focus(), 60);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [open]);

  const handleClose = () => {
    onChange("");
    setOpen(false);
  };

  return (
    <motion.div
      animate={{ width: open ? 190 : 32 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="relative flex h-8 items-center overflow-hidden rounded-md border border-border bg-background/80"
    >
      <button
        type="button"
        onClick={() => (open ? inputRef.current?.focus() : setOpen(true))}
        aria-label={open ? "Focus log search" : "Open log search"}
        className="flex h-8 w-8 shrink-0 items-center justify-center text-muted-foreground hover:text-primary transition-colors"
      >
        <Search className="h-3.5 w-3.5" />
      </button>
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`h-full w-full bg-transparent pr-7 text-[11px] text-foreground placeholder:text-muted-foreground focus:outline-none transition-opacity duration-200 ${
          open ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      />
      {open && (
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close log search"
          className="absolute right-1.5 flex h-5 w-5 items-center justify-center text-muted-foreground hover:text-foreground"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// 9. Liquid heart — fills like a glass, sloshes on pulse, then settles
// ---------------------------------------------------------------------------
export interface LiquidHeartProps {
  /** Signal fill ratio from 0 to 1 */
  fill: number;
  /** Increments or changes on each beat / spike to trigger a slosh */
  pulseKey: string | number;
  size?: number;
}

export function LiquidHeart({
  fill,
  pulseKey,
  size = 42,
}: LiquidHeartProps) {
  const clamped = Math.max(0.05, Math.min(1, fill));
  const yOffset = 100 - clamped * 88 - 6;

  return (
    <motion.div
      key={pulseKey}
      initial={{ scale: 1.14 }}
      animate={{ scale: 1 }}
      transition={{ type: "spring", stiffness: 320, damping: 14 }}
      className="relative shrink-0"
      style={{ width: size, height: size }}
      aria-label={`Signal fill ${Math.round(clamped * 100)}%`}
    >
      <svg viewBox="0 0 100 100" width={size} height={size} className="overflow-visible">
        <defs>
          <clipPath id="bio-liquid-heart-clip">
            <path d="M50 88 C20 68, 6 48, 6 30 C6 15, 18 6, 31 6 C40 6, 47 11, 50 18 C53 11, 60 6, 69 6 C82 6, 94 15, 94 30 C94 48, 80 68, 50 88 Z" />
          </clipPath>
        </defs>

        {/* Glass outline */}
        <path
          d="M50 88 C20 68, 6 48, 6 30 C6 15, 18 6, 31 6 C40 6, 47 11, 50 18 C53 11, 60 6, 69 6 C82 6, 94 15, 94 30 C94 48, 80 68, 50 88 Z"
          fill="hsl(var(--muted) / 0.5)"
          stroke="hsl(var(--primary) / 0.55)"
          strokeWidth="3"
        />

        {/* Sloshing liquid */}
        <g clipPath="url(#bio-liquid-heart-clip)">
          <motion.g
            animate={{ y: yOffset }}
            transition={{ type: "spring", stiffness: 120, damping: 16 }}
          >
            <path
              d="M-100 8 Q-75 -4 -50 8 T0 8 T50 8 T100 8 T150 8 T200 8 V120 H-100 Z"
              fill="hsl(var(--primary) / 0.85)"
              style={{ animation: "liquid-wave 2.6s linear infinite" }}
            />
            <path
              d="M-100 12 Q-75 2 -50 12 T0 12 T50 12 T100 12 T150 12 T200 12 V120 H-100 Z"
              fill="hsl(var(--secondary) / 0.45)"
              style={{ animation: "liquid-wave 3.4s linear infinite reverse" }}
            />
          </motion.g>
        </g>

        {/* Specular highlight */}
        <path
          d="M24 25 C22 18, 28 14, 34 14"
          fill="none"
          stroke="white"
          strokeOpacity="0.45"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
    </motion.div>
  );
}
