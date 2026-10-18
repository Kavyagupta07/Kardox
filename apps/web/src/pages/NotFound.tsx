import { Link } from "react-router-dom";
import { Button } from "../components/ui";

export default function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center px-4 text-center">
      <div>
        <p className="text-6xl font-semibold text-ink-100">404</p>
        <p className="mt-3 text-sm text-ink-400">That page doesn't exist.</p>
        <Link to="/" className="mt-6 inline-block">
          <Button>Back to safety</Button>
        </Link>
      </div>
    </div>
  );
}
