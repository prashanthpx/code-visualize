import { Home } from "./pages/Home";
import { LessonPage } from "./pages/Lesson";
import { Playground } from "./pages/Playground";
import { useRoute } from "./router";
import { RunnerProvider } from "./trace/RunnerContext";

export function App() {
  const route = useRoute();
  return (
    <RunnerProvider>
      {route.page === "home" && <Home />}
      {route.page === "lesson" && <LessonPage id={route.id} />}
      {route.page === "play" && <Playground params={route.params} />}
    </RunnerProvider>
  );
}
