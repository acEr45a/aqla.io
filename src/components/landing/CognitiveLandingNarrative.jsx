import React, { useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowDown, ArrowUpRight, BookOpen, Focus, Leaf, Pause, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import BrainScene from "@/components/story/BrainScene";
import { useLocoScroll } from "@/lib/LocoScrollProvider";

gsap.registerPlugin(ScrollTrigger);

const areas = {
  focus: { icon: Focus, title: "Focus", text: "Pause the timer when you step away. Only time on the clock counts toward your session." },
  learning_capacity: { icon: BookOpen, title: "Learning", text: "Add a label so you can see what you practiced and for how long." },
  sleep_recovery: { icon: Leaf, title: "Recovery", text: "Log a walk, a glass of water or time away from your screen." },
};

export default function CognitiveLandingNarrative({ native: nativeLayout, reducedMotion, onDemo, demoOpen, paused, onPauseChange }) {
  const section = useRef(null), viewport = useRef(null), hero = useRef(null), second = useRef(null);
  const progressRef = useRef(0), cue = useRef(null), requestedFocus = useRef(null);
  const [resetToken, setResetToken] = useState(0);
  const [selectedRegion, setSelectedRegion] = useState("focus");
  const { instance, ready } = useLocoScroll();
  const [mapVisible, setMapVisible] = useState(false);
  const [staticView, setStaticView] = useState(false);
  const native = nativeLayout || staticView;
  const onStatic = React.useCallback(() => setStaticView(true), []);

  function jumpChapter() {
    const destination = mapVisible ? "intro" : "map";
    requestedFocus.current = destination;
    const element = section.current;
    const distance = destination === "map" ? element.offsetHeight - window.innerHeight : 0;
    const target = Math.max(0, window.scrollY + element.getBoundingClientRect().top + distance);
    const scroll = instance.current?.lenisInstance;
    if (scroll) scroll.scrollTo(target, { immediate: paused, duration: .95 });
    else window.scrollTo({ top: target, behavior: paused ? "instant" : "smooth" });
  }

  useLayoutEffect(() => {
    if (native) {
      requestedFocus.current = null;
      progressRef.current = 0;
      setMapVisible(false);
      return;
    }
    const proxy = { value: 0 };
    let map = false;
    let focusFrame;
    const frame = viewport.current;
    const update = () => {
      // Transfer interaction as soon as the outgoing buttons disappear.
      // power1.inOut maps 40% of the timeline to 32% of camera travel.
      const next = proxy.value >= (paused ? .5 : .32);
      if (map !== next) {
        map = next;
        setMapVisible(map);
      }
      progressRef.current = paused ? Number(map) : proxy.value;
      frame.style.setProperty("--passage", String(progressRef.current));
      const target = requestedFocus.current;
      if (!target || (target === "map" ? proxy.value < .94 : proxy.value > .02)) return;
      requestedFocus.current = null;
      const source = cue.current;
      // An explicit jump should land on a useful control. Never move focus
      // during ordinary scrolling or take it back from someone who tabbed on.
      cancelAnimationFrame(focusFrame);
      focusFrame = requestAnimationFrame(() => {
        if (source && source === document.activeElement) {
          const panel = target === "map" ? second.current : hero.current;
          panel?.querySelector("button")?.focus({ preventScroll: true });
        }
      });
    };
    setMapVisible(false);
    const context = gsap.context(() => {
      // CSS sticky keeps layout stable through refreshes and anchor jumps. All
      // the spatial choreography comes from this one scroll-linked timeline.
      const timeline = gsap.timeline({
        scrollTrigger: {
          trigger: section.current, start: "top top", end: "bottom bottom",
          scrub: paused ? true : .22, invalidateOnRefresh: true,
        },
      });
      timeline.to(proxy, { value: 1, duration: 1, ease: "power1.inOut", onUpdate: update }, 0);
      if (paused) {
        // Keep both chapters reachable without interpolating their positions.
        timeline.set(hero.current, { autoAlpha: 0 }, .5)
          .set(second.current, { autoAlpha: 1 }, .5);
        return;
      }

      // Let the map heading arrive above the outgoing actions. Animate children
      // so the chapter's CSS centering transform survives refresh and reversal.
      timeline.to(hero.current, { autoAlpha: 0, duration: .21, ease: "sine.inOut" }, .19)
        .to(hero.current.children, { y: 22, duration: .18, stagger: .025, ease: "sine.inOut" }, .18)
        .fromTo(second.current, { autoAlpha: 0 },
          { autoAlpha: 1, duration: .14, ease: "sine.out" }, .38)
        .fromTo(second.current.children, { y: 24 }, {
          y: 0, duration: .29, stagger: .036, ease: "power2.out",
        }, .38);
    }, section);
    const loco = instance.current;
    const sync = () => ScrollTrigger.update();
    loco?.on?.("scroll", sync);
    ScrollTrigger.refresh();
    return () => {
      loco?.off?.("scroll", sync);
      cancelAnimationFrame(focusFrame);
      context.revert();
      frame.style.removeProperty("--passage");
    };
  }, [native, paused, ready, instance]);

  const reset = () => {
    setResetToken(value => value + 1);
    setSelectedRegion("focus");
  };
  return (
    <section ref={section} className={native ? "cog-narrative is-native" : "cog-narrative"} aria-label="AQLA introduction">
      <div ref={viewport} className="cog-narrative-viewport" data-chapter={mapVisible ? "map" : "intro"}>
        <div className="cog-narrative-art" aria-hidden="true">
          <BrainScene mode="landing" native={native} progressRef={progressRef} selectedRegion={selectedRegion}
            onSelectRegion={setSelectedRegion} paused={paused || demoOpen} reducedMotion={reducedMotion}
            resetToken={resetToken} chapter={mapVisible} onStatic={onStatic}/>
        </div>
        <div className="cog-hero" ref={hero} inert={mapVisible && !native}>
          <h1>Proud to be human<span>.</span></h1>
          <p>Do distracting arrows slow you down? Try 24 trials in 36 seconds.</p>
          <div className="cog-hero-actions">
            <Button asChild className="cog-button h-auto shadow-none">
              <Link to="/experiment">Arrow experiment <ArrowUpRight className="hidden sm:block" size={18} aria-hidden="true" /></Link>
            </Button>
            <Button type="button" variant="outline" className="cog-button cog-button-outline h-auto shadow-none" onClick={onDemo} aria-haspopup="dialog">
              Digit demo
            </Button>
          </div>
        </div>
        <div className="cog-mind-chapter" ref={second} inert={!mapVisible && !native}>
          <h2>Your mind<br/>at <em>work.</em></h2>
          <div className="cog-map-options" role="group" aria-label="Explore the illustrative map">
            {Object.entries(areas).map(([key, { icon: Icon, title }]) =>
              <button key={key} aria-pressed={key === selectedRegion} onClick={() => setSelectedRegion(key)}>
                <Icon size={17}/>{title}
              </button>
            )}
          </div>
          <p aria-live="polite">{areas[selectedRegion].text}</p>
          <p className="cog-map-note">The illustration groups your records by topic. It doesn’t measure brain activity.</p>
          <a className="cog-text-link" href="#attention">See the digit rule <ArrowDown size={16}/></a>
        </div>
        {!staticView && <div className="cog-visual-controls">
          {!reducedMotion && <button onClick={() => onPauseChange(value => !value)} aria-pressed={paused}>
            {paused ? <Play size={15}/> : <Pause size={15}/>}{paused ? "Resume visual" : "Pause visual"}
          </button>}
          <button onClick={reset}><RotateCcw size={15}/>Reset view</button>
        </div>}
        {!native && <button ref={cue} className="cog-scroll-cue" onClick={jumpChapter}
          onBlur={() => { requestedFocus.current = null; }}>
          <ArrowDown size={16} aria-hidden="true"/>{mapVisible ? "Back to the start" : "Explore the map"}
        </button>}
      </div>
    </section>
  );
}
