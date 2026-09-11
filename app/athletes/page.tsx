import type { Metadata } from "next";
import { AthleteDirectory } from "@/components/athlete-directory";
export const metadata: Metadata = { title: "Find your athlete" };
export default function Athletes() {
  return (
    <div className="page-wrap">
      <div className="eyebrow">THE PEOPLE BEHIND THE PERFORMANCES</div>
      <div className="directory-heading">
        <h1>
          Find your <em>athlete.</em>
        </h1>
        <p>
          Different distances. Shared ambition.
          <br />
          Find the experience that speaks to your next goal.
        </p>
      </div>
      <p className="demo-note">
        Preview roster — fictional names, achievements and prices. Stock
        photographs are illustrative; no athlete affiliation is implied.
      </p>
      <AthleteDirectory />
    </div>
  );
}
