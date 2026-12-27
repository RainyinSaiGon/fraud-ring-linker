import { useEffect, useState } from "react";
import { ApiError } from "../api";

export type QueueState<T> =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; rows: T[] };

/** Each queue loads independently so a single failed request doesn't hide the others. */
export function useQueue<T>(load: (signal: AbortSignal) => Promise<T[]>, reload: number, delay = 0) {
  const [state, setState] = useState<QueueState<T>>({ status: "loading" });
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setState({ status: "loading" });
    function start() {
      load(signal).then(
        (rows) => {
          if (!signal.aborted) setState({ status: "ready", rows });
        },
        (error: unknown) => {
          if (!signal.aborted) {
            setState({ status: "error", message: error instanceof ApiError ? error.message : "Something went wrong." });
          }
        },
      );
    }
    const timer = delay ? setTimeout(start, delay) : undefined;
    if (!timer) start();
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [load, reload, delay]);
  return state;
}
