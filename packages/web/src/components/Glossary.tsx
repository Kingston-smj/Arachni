import {
  FEE_LABELS,
  PROFESSOR_HELP_LABELS,
  ROUTE_LABELS,
  SOURCE_STATUS_LABELS,
} from '@arachni/schema';
import { Modal } from './Modal';

export function Glossary({ onClose }: { onClose: () => void }) {
  return (
    <Modal eyebrow="How to read Arachni" title="Badges, labels & what they mean" onClose={onClose} wide>
      <div className="glossary">
        <section>
          <h3>◆ Hidden gem · low-traction</h3>
          <p>
            A <strong>curator’s hint that this award is less crowded or less well known</strong> than the famous ones (Chevening, Commonwealth,
            Fulbright). Usually that means fewer applicants per place, a newer or regional scheme, or a funding route people overlook — so a strong
            applicant has a more realistic shot. It is <em>not</em> a guarantee of easier selection and it is not based on an official
            acceptance-rate statistic; treat it as “worth a serious application”, not “safe bet”.
          </p>
        </section>
        <section>
          <h3>Professor contact: is it useful?</h3>
          <p>
            Some scholarships are decided by a central panel; for others you first need a professor or lab to take you on (and sometimes nominate
            you for funding). This label tells you whether cold-emailing a professor is part of the route:
          </p>
          <ul>
            <li>
              <strong>{PROFESSOR_HELP_LABELS.high}</strong> — emailing a professor is the route or strongly improves your odds (e.g. MEXT nomination,
              lab-funded RA, research master’s). Send a short, specific email with a one-page research idea.
            </li>
            <li>
              <strong>{PROFESSOR_HELP_LABELS.medium}</strong> — a reply helps, but the final decision is mostly central or admission-based.
            </li>
            <li>
              <strong>{PROFESSOR_HELP_LABELS.low}</strong> — little influence on the award; fit emails are optional.
            </li>
            <li>
              <strong>{PROFESSOR_HELP_LABELS.not_needed}</strong> — a normal central application; no professor contact needed.
            </li>
            <li>
              <strong>{PROFESSOR_HELP_LABELS.not_useful}</strong> — don’t bother for this one (central selection, or you are not eligible yet).
            </li>
          </ul>
          <p>
            <strong>Target labs</strong> are the specific research groups or centres Arachni suggests emailing for that programme, with a link to the
            lab page. Verify the professor is still active and taking students before writing.
          </p>
        </section>
        <section>
          <h3>How to apply (route)</h3>
          <ul>
            <li><strong>{ROUTE_LABELS.central}</strong> — one official application portal decides; no professor needed.</li>
            <li><strong>{ROUTE_LABELS.professor_dependent}</strong> — you need a professor/lab to accept or nominate you first.</li>
            <li><strong>{ROUTE_LABELS.institution_nomination}</strong> — a university or government body nominates you.</li>
            <li><strong>{ROUTE_LABELS.mixed}</strong> — two routes exist (e.g. embassy vs university); pick one.</li>
          </ul>
        </section>
        <section>
          <h3>Application fee</h3>
          <ul>
            <li><strong>{FEE_LABELS.free}</strong> — no fee to apply.</li>
            <li><strong>{FEE_LABELS.paid}</strong> — a fee applies (amount in the card when known).</li>
            <li><strong>{FEE_LABELS.varies}</strong> — depends on the route, programme or country.</li>
            <li><strong>{FEE_LABELS.unknown}</strong> — not stated on the official page we checked; look before submitting.</li>
          </ul>
        </section>
        <section>
          <h3>Freshness &amp; auto-check status</h3>
          <ul>
            <li><strong>{SOURCE_STATUS_LABELS.ok}</strong> — the page was fetched this cycle and a parser read a date/status signal from it. Evidence is shown on the card.</li>
            <li><strong>{SOURCE_STATUS_LABELS.manual}</strong> — the link is live but there is no automatic parser; a human should read the page.</li>
            <li><strong>{SOURCE_STATUS_LABELS.blocked}</strong> — bot protection or robots.txt refused automated access. Arachni does not bypass it; use “Open manually”.</li>
            <li><strong>{SOURCE_STATUS_LABELS.broken}</strong> — HTTP 404/410: the link moved or died; open the alternative page or search for it.</li>
            <li><strong>{SOURCE_STATUS_LABELS.error}</strong> — timeout or server error during the check; the site may still work in a browser.</li>
            <li><strong>{SOURCE_STATUS_LABELS.skipped}</strong> — no check has run yet (offline refresh with no previous result).</li>
          </ul>
          <p>
            Auto-check results are <strong>signals, not overwrites</strong>. If a page shows a different closing date, the curated record stays as
            written and the card gets a “needs review” flag so a human can decide.
          </p>
        </section>
        <section>
          <h3>Other labels</h3>
          <ul>
            <li><strong>Confirmed</strong> deadline — seen on the official page for this cycle. <strong>Reported</strong> — from a secondary source or an earlier cycle; verify. <strong>TBA</strong> — not yet announced for the coming cycle.</li>
            <li><strong>Watchlist</strong> — closed for this cycle or not a realistic route yet (e.g. needs 2,800 hours of work experience). Kept so you can plan ahead; hide it with the “Include watchlist items” toggle.</li>
            <li><strong>Coverage</strong> — ✓ yes, ◐ partial, ✗ no, ? not stated on the official page. Cash stipends are not counted as housing.</li>
            <li><strong>Approx USD/month</strong> — a rough conversion using a fixed FX table (date shown in the header), for comparing stipends only.</li>
          </ul>
        </section>
      </div>
    </Modal>
  );
}
