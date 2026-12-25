import PageLoader from "@/components/common/PageLoader";
import React, { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/AuthContext";
import { readTasks } from "@/lib/taskResults";
import ReactionTest from "@/components/tests/ReactionTest";
import AttentionTest from "@/components/tests/AttentionTest";
import MemoryTest from "@/components/tests/MemoryTest";
import NBackTest from "@/components/tests/NBackTest";
import TaskSwitchTest from "@/components/tests/TaskSwitchTest";
import SpatialTest from "@/components/tests/SpatialTest";
import VerbalFluencyTest from "@/components/tests/VerbalFluencyTest";
import { Zap, Eye, Layers, Brain, Shuffle, Box, MessageSquareText, Check, X } from "lucide-react";

const TESTS = [
  { type: "reaction_time", name: "Reaction time", desc: "Respond as soon as the signal appears.", icon: Zap, minutes: "~1 min", Component: ReactionTest },
  { type: "sustained_attention", name: "Sustained attention", desc: "Respond to every digit except 3.", icon: Eye, minutes: "~1 min", Component: AttentionTest },
  { type: "memory_recall", name: "Digit Span", desc: "Forward and backward digit recall.", icon: Layers, minutes: "~2 min", Component: MemoryTest },
  { type: "working_memory", name: "Working memory", desc: "Tap when a letter repeats the one right before it.", icon: Brain, minutes: "~1 min", Component: NBackTest },
  { type: "task_switching", name: "Cognitive flexibility", desc: "Answer a simple question about a number — the question keeps changing.", icon: Shuffle, minutes: "~1 min", Component: TaskSwitchTest },
  { type: "visual_spatial", name: "Visual–spatial", desc: "Is the shape the same one turned around, or flipped?", icon: Box, minutes: "~1 min", Component: SpatialTest },
  { type: "verbal_fluency", name: "Verbal fluency", desc: "Name distinct animals within one minute.", icon: MessageSquareText, minutes: "~1 min", Component: VerbalFluencyTest },
];

export default function CognitiveTests() {
  const { user, isLoadingAuth } = useAuth();
  if (isLoadingAuth) return <PageLoader inline label="Checking your account…" />;
  if (!user?.id) return <p role="alert">Sign in to view your tasks.</p>;
  return <Tasks key={user.id} owner={user.id} />;
}

function Tasks({ owner }) {
  const [results, setResults] = useState(null);
  const [active, setActive] = useState(null);
  const [error, setError] = useState("");
  const [revision, refresh] = useState(0);
  const saving = React.useRef(false);

  useEffect(() => {
    let cancelled = false;
    readTasks(supabase, owner).then(rows => {
      if (!cancelled) setResults(rows);
    }).catch(() => {
      if (!cancelled) setError("Couldn’t load your task results.");
    });
    return () => { cancelled = true; };
  }, [owner, revision]);

  const onTestComplete = async (test, { raw, score }) => {
    if (saving.current) return;
    saving.current = true;
    setActive(null);
    setResults(null);
    try {
      const { error } = await supabase.from("cognitive_tests").insert({
        created_by_id: owner, test_type: test.type, raw_results: raw,
        normalized_score: score, completed_date: new Date().toISOString(), valid: true,
      });
      if (error) throw error;
      refresh(n => n + 1);
    } catch {
      setError("Couldn’t confirm the save. Reload results before trying again.");
    } finally {
      saving.current = false;
    }
  };

  if (error) return <div className="p-8" role="alert">{error} <button onClick={() => {
    setError("");
    refresh(n => n + 1);
  }}>Reload results</button></div>;
  if (!results) return <PageLoader inline label="Checking saved results…" />;

  if (active) {
    const test = TESTS.find((t) => t.type === active);
    const C = test.Component;
    return (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-background flex flex-col">
        <div className="flex items-center justify-between px-6 py-5">
          <p className="text-xs text-muted-foreground tracking-widest uppercase">{test.name}</p>
          <button onClick={() => setActive(null)} aria-label="Exit test" className="grid size-11 place-items-center text-muted-foreground hover:text-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 flex items-center justify-center px-6">
          <div className="w-full h-full max-h-[70vh] flex items-center justify-center">
            <C onComplete={(r) => onTestComplete(test, r)} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-6 py-10">
      <p className="text-xs text-muted-foreground tracking-widest uppercase">Practice tasks</p>
      <h1 className="mt-2 text-3xl md:text-4xl font-light text-foreground">Your task results</h1>
      <p className="mt-3 text-sm text-muted-foreground max-w-lg leading-relaxed">
        Completed tasks save automatically. Each row shows the latest attempt. Practice and device timing can affect your results.
      </p>
      {!Object.keys(results).length && <p className="mt-4">No saved task results yet.</p>}

      <div className="mt-10 space-y-3">
        {TESTS.map((t) => {
          const done = results?.[t.type];
          return (
            <div key={t.type} className="aqla-panel rounded-2xl px-4 py-5 flex flex-wrap items-center gap-3">
              <t.icon className="w-5 h-5 text-primary shrink-0" strokeWidth={1.5} />
              <div className="flex-1 min-w-[120px]">
                <p className="text-sm text-foreground">{t.name}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{t.desc}</p>
                {done && <p className="mt-2 text-sm text-foreground">Task · {done.date} · {done.result}</p>}
              </div>
              <span className="text-xs text-muted-foreground tabular-nums hidden sm:block">{t.minutes}</span>
              {done ? (
                <button onClick={() => { setActive(t.type); }}
                  className="inline-flex min-h-11 items-center gap-1.5 text-xs text-primary hover:opacity-80">
                  <Check className="w-3.5 h-3.5" /> Retake
                </button>
              ) : (
                <button onClick={() => setActive(t.type)}
                  className="px-5 py-2.5 rounded-full bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 transition-opacity">
                  Start
                </button>
              )}
            </div>
          );
        })}
      </div>

    </div>
  );
}
