import { useRef, useState } from "react";
import { commitGedcomImport, previewGedcomImport } from "../api";
import { buildDecisions, classifyImportError, fileIssue, importSummary } from "../model/gedcomImport.js";

const noRows = [];

function confirmationFor(preview, decisions) {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const idempotencyKey = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return { previewHash: preview.preview_hash, idempotencyKey, decisions };
}

export default function useGedcomImport(clanId) {
  const [step, setStep] = useState(1);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [choices, setChoices] = useState({});
  const [result, setResult] = useState(null);
  const [issue, setIssue] = useState(null);
  const [busy, setBusy] = useState(false);
  const request = useRef(null);
  const inFlight = useRef(false);
  const duplicates = preview?.duplicates ?? noRows;
  const decisions = buildDecisions(duplicates, choices);
  const unresolved = duplicates.length - decisions.length;
  const estimate = importSummary(preview?.people ?? noRows, decisions);
  const ready = Boolean(preview?.preview_hash) && !unresolved && Boolean(estimate.created || estimate.merged);

  function resetPreview() {
    setPreview(null);
    setChoices({});
    request.current = null;
  }

  function selectFile(nextFile) {
    resetPreview();
    setIssue(null);
    setFile(nextFile);
    setStep(1);
  }

  function goTo(nextStep) {
    setIssue(null);
    setStep(nextStep);
  }

  async function submit(phase) {
    if (inFlight.current || !file || fileIssue(file) || (phase === "commit" && !ready)) return;
    inFlight.current = true;
    setBusy(true);
    setIssue(null);
    try {
      if (phase === "preview") {
        resetPreview();
        const data = await previewGedcomImport(file, clanId);
        if (!data?.preview_hash || !Array.isArray(data.people) || !Array.isArray(data.families) ||
            !Array.isArray(data.duplicates) || !Array.isArray(data.warnings)) throw new Error("Invalid GEDCOM preview response");
        setPreview(data);
        setStep(2);
      } else {
        request.current ??= confirmationFor(preview, decisions);
        const data = await commitGedcomImport(file, clanId, request.current);
        if (data?.import_id == null || !data.created) throw new Error("Invalid GEDCOM commit response");
        setResult(data);
        setStep(5);
      }
    } catch (error) {
      const nextIssue = classifyImportError(error, phase);
      setIssue(nextIssue);
      if (nextIssue.recovery === "refresh") {
        resetPreview();
        setStep(2);
      } else if (nextIssue.recovery !== "replay") request.current = null;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return { busy, choices, duplicates, estimate, file, goTo, inFlight, issue, preview, ready, result, selectFile, setChoices, step, submit, unresolved };
}
