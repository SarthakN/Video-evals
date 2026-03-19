const state = {
  report: null,
  rawJudge: null,
  rawReportVisible: true,
  videoUrl: null,
  videoFile: null,
  videoMeta: null,
  extractedFrames: [],
  serverConfig: null,
};

const $ = (selector) => document.querySelector(selector);
const els = {
  videoFile: $("#videoFile"),
  selectedFileName: $("#selectedFileName"),
  videoDurationValue: $("#videoDurationValue"),
  videoResolutionValue: $("#videoResolutionValue"),
  videoSizeValue: $("#videoSizeValue"),
  statusBanner: $("#statusBanner"),
  videoWorkspace: $("#videoWorkspace"),
  videoPreview: $("#videoPreview"),
  frameStrip: $("#frameStrip"),
  refreshFramesButton: $("#refreshFramesButton"),
  modelInput: $("#modelInput"),
  apiKeyInput: $("#apiKeyInput"),
  runIdInput: $("#runIdInput"),
  promptInput: $("#promptInput"),
  generationLatencyInput: $("#generationLatencyInput"),
  generationCostInput: $("#generationCostInput"),
  generationSuccessInput: $("#generationSuccessInput"),
  manualFailureModesInput: $("#manualFailureModesInput"),
  normalizeWeightsButton: $("#normalizeWeightsButton"),
  runEvaluationButton: $("#runEvaluationButton"),
  downloadReportButton: $("#downloadReportButton"),
  weightTransformation: $("#weightTransformation"),
  weightTemporal: $("#weightTemporal"),
  weightSalience: $("#weightSalience"),
  weightTransition: $("#weightTransition"),
  weightRealism: $("#weightRealism"),
  weightAesthetic: $("#weightAesthetic"),
  minCupAreaRatio: $("#minCupAreaRatio"),
  minBeansScore: $("#minBeansScore"),
  blockedFailureModes: $("#blockedFailureModes"),
  weightTotalValue: $("#weightTotalValue"),
  emptyState: $("#emptyState"),
  resultsContent: $("#resultsContent"),
  summaryCards: $("#summaryCards"),
  aggregateTable: $("#aggregateTable"),
  runTable: $("#runTable"),
  judgeSummary: $("#judgeSummary"),
  apiMeta: $("#apiMeta"),
  rawReportOutput: $("#rawReportOutput"),
  toggleRawReportButton: $("#toggleRawReportButton"),
};

function setStatus(message, tone) {
  els.statusBanner.textContent = message;
  els.statusBanner.className = `status-banner status-${tone}`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function prettyLabel(value) {
  return value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function round(value, digits = 2) {
  return Number(value.toFixed(digits));
}

function average(values) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function boolScore(value) {
  return value ? 100 : 0;
}

function oneToFiveScore(value) {
  return ((value - 1) / 4) * 100;
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 B";
  }
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${value.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds)) {
    return "Not loaded";
  }
  const total = Math.max(0, Math.round(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function finiteDuration(value) {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function csvInput(value) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function getWeights() {
  return {
    transformation_accuracy: Number(els.weightTransformation.value),
    temporal_consistency: Number(els.weightTemporal.value),
    product_salience: Number(els.weightSalience.value),
    transition_quality: Number(els.weightTransition.value),
    visual_realism: Number(els.weightRealism.value),
    aesthetic: Number(els.weightAesthetic.value),
  };
}

function getScorecardConfig() {
  return {
    weights: getWeights(),
    minCupAreaRatioFinal: Number(els.minCupAreaRatio.value),
    minBeansReplacedScore: Number(els.minBeansScore.value),
    requiredFailureFreeModes: csvInput(els.blockedFailureModes.value),
  };
}

function updateWeightTotal() {
  const total = Object.values(getWeights()).reduce((sum, value) => sum + value, 0);
  els.weightTotalValue.textContent = total.toFixed(2);
  els.weightTotalValue.style.color = Math.abs(total - 1) < 0.001 ? "var(--success)" : "var(--warning)";
}

function normalizeWeights() {
  const total = Object.values(getWeights()).reduce((sum, value) => sum + value, 0);
  if (total <= 0) {
    setStatus("Cannot normalize weights because the sum is zero.", "error");
    return;
  }
  [
    els.weightTransformation,
    els.weightTemporal,
    els.weightSalience,
    els.weightTransition,
    els.weightRealism,
    els.weightAesthetic,
  ].forEach((input) => {
    input.value = round(Number(input.value) / total, 2);
  });
  updateWeightTotal();
  setStatus("Weights normalized to sum to 1.00.", "success");
}

function clearResults() {
  state.report = null;
  state.rawJudge = null;
  els.resultsContent.classList.add("hidden");
  els.emptyState.classList.remove("hidden");
  els.downloadReportButton.disabled = true;
  els.rawReportOutput.textContent = "";
  els.judgeSummary.innerHTML = "";
  els.apiMeta.innerHTML = "";
}

function revokeVideoUrl() {
  if (state.videoUrl) {
    URL.revokeObjectURL(state.videoUrl);
    state.videoUrl = null;
  }
}

function resetVideoWorkspace() {
  state.videoFile = null;
  state.videoMeta = null;
  state.extractedFrames = [];
  revokeVideoUrl();
  els.videoWorkspace.classList.add("hidden");
  els.videoPreview.removeAttribute("src");
  els.videoPreview.load();
  els.selectedFileName.textContent = "None";
  els.videoDurationValue.textContent = "Not loaded";
  els.videoResolutionValue.textContent = "Not loaded";
  els.videoSizeValue.textContent = "Not loaded";
  els.frameStrip.innerHTML = `<div class="frame-empty">Upload a video to extract start, midpoint, and final frames.</div>`;
}

function once(target, eventName) {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      target.removeEventListener(eventName, onSuccess);
      target.removeEventListener("error", onError);
    };
    const onSuccess = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error(`Failed while waiting for ${eventName}.`));
    };
    target.addEventListener(eventName, onSuccess);
    target.addEventListener("error", onError);
  });
}

async function captureFrame(videoUrl, targetTime, label) {
  const captureVideo = document.createElement("video");
  captureVideo.src = videoUrl;
  captureVideo.muted = true;
  captureVideo.playsInline = true;
  captureVideo.crossOrigin = "anonymous";

  await once(captureVideo, "loadedmetadata");
  await once(captureVideo, "loadeddata");

  const duration = finiteDuration(captureVideo.duration);
  const requestedTime = Number.isFinite(targetTime) ? targetTime : 0;
  const safeTime = Math.min(Math.max(requestedTime, 0), Math.max(duration - 0.05, 0));
  captureVideo.currentTime = safeTime;
  await once(captureVideo, "seeked");

  const canvas = document.createElement("canvas");
  canvas.width = captureVideo.videoWidth;
  canvas.height = captureVideo.videoHeight;
  const context = canvas.getContext("2d");
  context.drawImage(captureVideo, 0, 0, canvas.width, canvas.height);

  return {
    label,
    timestampSeconds: safeTime,
    timestampLabel: formatDuration(safeTime),
    dataUrl: canvas.toDataURL("image/jpeg", 0.86),
  };
}

async function extractFrames() {
  if (!state.videoUrl || !state.videoMeta) {
    return;
  }

  els.refreshFramesButton.disabled = true;
  els.frameStrip.innerHTML = `<div class="frame-empty">Extracting frames...</div>`;

  try {
    const duration = finiteDuration(state.videoMeta.duration);
    const targets = [
      { label: "Start", time: 0 },
      { label: "Midpoint", time: duration / 2 },
      { label: "Final", time: Math.max(duration - 0.1, 0) },
    ];

    const frames = [];
    for (const target of targets) {
      frames.push(await captureFrame(state.videoUrl, target.time, target.label));
    }
    state.extractedFrames = frames;

    els.frameStrip.innerHTML = frames
      .map(
        (frame) => `
          <div class="frame-card">
            <img class="frame-thumb" src="${frame.dataUrl}" alt="${escapeHtml(frame.label)} frame" />
            <strong>${escapeHtml(frame.label)}</strong>
            <span>${escapeHtml(frame.timestampLabel)}</span>
          </div>
        `
      )
      .join("");
  } catch (error) {
    state.extractedFrames = [];
    els.frameStrip.innerHTML = `<div class="frame-empty">Unable to extract frames from this video in the browser.</div>`;
    setStatus(error.message, "error");
  } finally {
    els.refreshFramesButton.disabled = false;
  }
}

async function loadVideo(file) {
  clearResults();
  revokeVideoUrl();

  state.videoFile = file;
  state.videoUrl = URL.createObjectURL(file);
  els.videoPreview.src = state.videoUrl;

  try {
    await once(els.videoPreview, "loadedmetadata");
    state.videoMeta = {
      duration: finiteDuration(els.videoPreview.duration),
      width: els.videoPreview.videoWidth,
      height: els.videoPreview.videoHeight,
    };

    els.selectedFileName.textContent = file.name;
    els.videoDurationValue.textContent = formatDuration(state.videoMeta.duration);
    els.videoResolutionValue.textContent = `${state.videoMeta.width} x ${state.videoMeta.height}`;
    els.videoSizeValue.textContent = formatBytes(file.size);
    els.videoWorkspace.classList.remove("hidden");
    await extractFrames();
    setStatus(`Loaded video ${file.name}. Review the frames and run the automatic judge.`, "success");
  } catch (error) {
    resetVideoWorkspace();
    setStatus("The selected file could not be read as a browser-playable video.", "error");
  }
}

function buildJudgePayload() {
  if (!state.videoFile || !state.videoMeta || state.extractedFrames.length === 0) {
    throw new Error("Upload a video and wait for frame extraction before running the evaluation.");
  }

  return {
    apiKey: els.apiKeyInput.value.trim() || undefined,
    model: els.modelInput.value.trim() || (state.serverConfig?.defaultModel || "gpt-4.1-mini"),
    prompt: els.promptInput.value.trim(),
    video: {
      file_name: state.videoFile.name,
      size_bytes: state.videoFile.size,
      duration_seconds: round(state.videoMeta.duration, 3),
      width: state.videoMeta.width,
      height: state.videoMeta.height,
    },
    frames: state.extractedFrames.map((frame) => ({
      label: frame.label,
      timestamp_seconds: round(frame.timestampSeconds, 3),
      timestamp_label: frame.timestampLabel,
      data_url: frame.dataUrl,
      detail: "low",
    })),
  };
}

function evaluateRun(scoredRun, scorecardConfig) {
  const metric = scoredRun.metrics;
  const transformation = metric.transformation_accuracy;
  const temporal = metric.temporal_consistency;
  const transition = metric.transition_quality;
  const salience = metric.product_salience;
  const realism = metric.visual_realism;
  const aesthetic = metric.aesthetic;

  const transformationAccuracyScore = average([
    boolScore(transformation.is_scene_snowy),
    transformation.beans_replaced_score * 100,
    boolScore(transformation.cup_present),
    transformation.cup_area_ratio_final >= 0.5 ? 100 : (transformation.cup_area_ratio_final / 0.5) * 100,
    oneToFiveScore(transformation.transition_smoothness_1_to_5),
  ]);
  const temporalScore = Math.max(
    0,
    oneToFiveScore(temporal.score_1_to_5) -
      (temporal.has_flicker ? 15 : 0) -
      (temporal.has_shape_inconsistency ? 15 : 0) -
      (temporal.has_sudden_jumps ? 15 : 0)
  );
  const transitionScore = average([
    oneToFiveScore(transition.gradual_transition_1_to_5),
    oneToFiveScore(transition.smooth_object_morphs_1_to_5),
    oneToFiveScore(transition.visual_coherence_1_to_5),
  ]);
  const salienceScore = average([salience.cup_prominence_pct, boolScore(salience.cup_is_main_focal_point)]);
  const realismScore = Math.max(
    0,
    average([
      oneToFiveScore(realism.lighting_consistency_1_to_5),
      oneToFiveScore(realism.object_coherence_1_to_5),
      oneToFiveScore(realism.texture_realism_1_to_5),
    ]) - realism.artifact_count * 7.5
  );
  const aestheticScore = average([
    oneToFiveScore(aesthetic.cinematic_quality_1_to_5),
    oneToFiveScore(aesthetic.composition_1_to_5),
    oneToFiveScore(aesthetic.emotional_impact_1_to_5),
  ]);

  const categoryScores = {
    transformation_accuracy: round(transformationAccuracyScore),
    temporal_consistency: round(temporalScore),
    product_salience: round(salienceScore),
    transition_quality: round(transitionScore),
    visual_realism: round(realismScore),
    aesthetic: round(aestheticScore),
  };

  const totalScore = round(
    Object.entries(scorecardConfig.weights).reduce((sum, [key, weight]) => sum + categoryScores[key] * weight, 0)
  );

  const combinedFailureModes = [
    ...metric.failure_modes,
    ...csvInput(els.manualFailureModesInput.value),
  ];
  const blockReasons = [];
  if (!transformation.is_scene_snowy) blockReasons.push("scene_not_snowy");
  if (!transformation.cup_present) blockReasons.push("cup_missing");
  if (transformation.cup_area_ratio_final < scorecardConfig.minCupAreaRatioFinal) blockReasons.push("cup_too_small");
  if (transformation.beans_replaced_score < scorecardConfig.minBeansReplacedScore) blockReasons.push("beans_not_fully_replaced");
  combinedFailureModes
    .filter((mode) => scorecardConfig.requiredFailureFreeModes.includes(mode))
    .forEach((mode) => blockReasons.push(mode));

  return {
    run_id: els.runIdInput.value.trim() || "video_run",
    prompt: els.promptInput.value.trim(),
    blocked: blockReasons.length > 0,
    block_reasons: [...new Set(blockReasons)].sort(),
    total_score: totalScore,
    category_scores: categoryScores,
    efficiency: {
      latency_ms: Number(els.generationLatencyInput.value) + Number(state.rawJudge?.elapsedMs || 0),
      cost_usd: Number(els.generationCostInput.value),
      success: els.generationSuccessInput.checked,
    },
    failure_modes: [...new Set(combinedFailureModes)],
    metadata: {
      video: {
        file_name: state.videoFile.name,
        size_bytes: state.videoFile.size,
        duration_seconds: round(state.videoMeta.duration, 3),
        width: state.videoMeta.width,
        height: state.videoMeta.height,
      },
      judge: {
        model: state.rawJudge?.model || els.modelInput.value.trim(),
        response_id: state.rawJudge?.responseId || null,
        usage: state.rawJudge?.usage || null,
      },
    },
    judge_summary: state.rawJudge?.judged?.summary || null,
  };
}

function renderSummaryCards(report) {
  const cards = [
    ["Runs Evaluated", report.aggregate.num_runs, "The uploaded video is evaluated as one run."],
    ["Average Score", report.aggregate.avg_total_score, "Weighted score across the automatic judge metrics."],
    ["Unblocked Pass Rate", `${(report.aggregate.pass_rate_unblocked * 100).toFixed(1)}%`, "Whether the run cleared active hard gates."],
    ["Judge Latency", `${report.aggregate.avg_latency_ms.toFixed(0)} ms`, "Generation metadata plus the judge API roundtrip."],
  ];

  els.summaryCards.innerHTML = cards
    .map(
      ([label, value, note]) => `
        <article class="summary-card">
          <span class="meta-label">${escapeHtml(label)}</span>
          <strong class="summary-card-value">${escapeHtml(value)}</strong>
          <p class="summary-card-note">${escapeHtml(note)}</p>
        </article>
      `
    )
    .join("");
}

function renderAggregateTable(report) {
  const rows = [
    ["Average total score", report.aggregate.avg_total_score],
    ["Blocked runs", report.aggregate.blocked_runs],
    ["Success rate", `${(report.aggregate.success_rate * 100).toFixed(1)}%`],
    ["Average latency", `${report.aggregate.avg_latency_ms.toFixed(0)} ms`],
    ["Average cost", `$${report.aggregate.avg_cost_usd.toFixed(4)}`],
    ["Minimum cup area gate", report.config.min_cup_area_ratio_final],
    ["Minimum beans replaced gate", report.config.min_beans_replaced_score],
  ];

  els.aggregateTable.innerHTML = `
    <div class="table-shell">
      <table>
        <tbody>
          ${rows
            .map(
              ([label, value]) => `
                <tr>
                  <th>${escapeHtml(label)}</th>
                  <td>${escapeHtml(value)}</td>
                </tr>
              `
            )
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderRunTable(report) {
  const run = report.runs[0];
  const scoreRows = Object.entries(run.category_scores)
    .map(
      ([key, value]) => `
        <div class="metric-item">
          <span>${escapeHtml(prettyLabel(key))}</span>
          <strong>${escapeHtml(value.toFixed(2))}</strong>
        </div>
      `
    )
    .join("");

  els.runTable.innerHTML = `
    <div class="table-shell">
      <table>
        <tbody>
          <tr>
            <th>Run</th>
            <td>
              <div class="detail-list">
                <strong class="run-id">${escapeHtml(run.run_id)}</strong>
                <span>${escapeHtml(run.prompt)}</span>
              </div>
            </td>
          </tr>
          <tr>
            <th>Status</th>
            <td><span class="pill ${run.blocked ? "pill-danger" : "pill-success"}">${run.blocked ? "Blocked" : "Pass"}</span></td>
          </tr>
          <tr>
            <th>Total score</th>
            <td><strong>${escapeHtml(run.total_score.toFixed(2))}</strong></td>
          </tr>
          <tr>
            <th>Category scores</th>
            <td><div class="metric-list">${scoreRows}</div></td>
          </tr>
          <tr>
            <th>Block reasons</th>
            <td>${run.block_reasons.length ? escapeHtml(run.block_reasons.join(", ")) : "None"}</td>
          </tr>
          <tr>
            <th>Failure modes</th>
            <td>${run.failure_modes.length ? escapeHtml(run.failure_modes.join(", ")) : "None"}</td>
          </tr>
          <tr>
            <th>Video metadata</th>
            <td>
              <div class="detail-list">
                <span>${escapeHtml(run.metadata.video.file_name)}</span>
                <span>${escapeHtml(run.metadata.video.duration_seconds)} s</span>
                <span>${escapeHtml(run.metadata.video.width)} x ${escapeHtml(run.metadata.video.height)}</span>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  `;
}

function renderJudgeSummary(run) {
  const summary = run.judge_summary;
  if (!summary) {
    els.judgeSummary.innerHTML = "No judge summary available.";
    return;
  }

  els.judgeSummary.innerHTML = `
    <div class="detail-list">
      <span><strong>Verdict:</strong> ${escapeHtml(summary.verdict)}</span>
      <span><strong>Confidence:</strong> ${escapeHtml(summary.confidence)}</span>
      ${summary.notes.map((note) => `<span>${escapeHtml(note)}</span>`).join("")}
    </div>
  `;
}

function renderApiMeta(run) {
  const usage = run.metadata.judge.usage;
  els.apiMeta.innerHTML = `
    <div class="detail-list">
      <span><strong>Model:</strong> ${escapeHtml(run.metadata.judge.model || "Unknown")}</span>
      <span><strong>Response ID:</strong> ${escapeHtml(run.metadata.judge.response_id || "Unknown")}</span>
      <span><strong>Input tokens:</strong> ${escapeHtml(usage?.input_tokens ?? "Unknown")}</span>
      <span><strong>Output tokens:</strong> ${escapeHtml(usage?.output_tokens ?? "Unknown")}</span>
      <span><strong>Total tokens:</strong> ${escapeHtml(usage?.total_tokens ?? "Unknown")}</span>
    </div>
  `;
}

function renderReport(report) {
  state.report = report;
  els.emptyState.classList.add("hidden");
  els.resultsContent.classList.remove("hidden");
  els.downloadReportButton.disabled = false;
  renderSummaryCards(report);
  renderAggregateTable(report);
  renderRunTable(report);
  renderJudgeSummary(report.runs[0]);
  renderApiMeta(report.runs[0]);
  els.rawReportOutput.textContent = JSON.stringify(report, null, 2);
}

async function fetchServerConfig() {
  try {
    const response = await fetch("/api/config");
    const config = await response.json();
    state.serverConfig = config;
    if (config.defaultModel) {
      els.modelInput.value = config.defaultModel;
    }
    if (config.hasServerApiKey) {
      setStatus("Server detected an OPENAI_API_KEY. You can leave the API key field empty.", "success");
    }
  } catch {
    setStatus("UI loaded, but the local API server could not be reached yet.", "warning");
  }
}

async function runAutomaticEvaluation() {
  try {
    const judgePayload = buildJudgePayload();
    const scorecardConfig = getScorecardConfig();

    setStatus("Sending extracted frames to the VLM judge...", "warning");
    els.runEvaluationButton.disabled = true;

    const response = await fetch("/api/evaluate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(judgePayload),
    });
    const judgeResult = await response.json();
    if (!response.ok) {
      throw new Error(judgeResult.error || "Judge request failed.");
    }

    state.rawJudge = judgeResult;
    const scoredRun = {
      metrics: judgeResult.judged.metrics,
    };
    const evaluatedRun = evaluateRun(scoredRun, scorecardConfig);

    const report = {
      config: {
        weights: scorecardConfig.weights,
        min_cup_area_ratio_final: scorecardConfig.minCupAreaRatioFinal,
        min_beans_replaced_score: scorecardConfig.minBeansReplacedScore,
        required_failure_free_modes: scorecardConfig.requiredFailureFreeModes,
      },
      aggregate: {
        num_runs: 1,
        avg_total_score: evaluatedRun.total_score,
        pass_rate_unblocked: evaluatedRun.blocked ? 0 : 1,
        success_rate: evaluatedRun.efficiency.success ? 1 : 0,
        avg_latency_ms: evaluatedRun.efficiency.latency_ms,
        avg_cost_usd: evaluatedRun.efficiency.cost_usd,
        blocked_runs: evaluatedRun.blocked ? 1 : 0,
      },
      runs: [evaluatedRun],
    };

    renderReport(report);
    setStatus(`Automatic evaluation completed for ${state.videoFile.name}.`, "success");
  } catch (error) {
    clearResults();
    setStatus(error.message, "error");
  } finally {
    els.runEvaluationButton.disabled = false;
  }
}

function downloadReport() {
  if (!state.report) {
    return;
  }

  const blob = new Blob([JSON.stringify(state.report, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const stem = state.videoFile ? state.videoFile.name.replace(/\.[^.]+$/, "") : "video-evals-report";
  anchor.href = url;
  anchor.download = `${stem}-report.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function toggleRawReport() {
  state.rawReportVisible = !state.rawReportVisible;
  els.rawReportOutput.classList.toggle("hidden", !state.rawReportVisible);
  els.toggleRawReportButton.textContent = state.rawReportVisible ? "Hide JSON" : "Show JSON";
}

function bindEvents() {
  els.videoFile.addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (!file) {
      return;
    }
    await loadVideo(file);
  });

  els.refreshFramesButton.addEventListener("click", extractFrames);
  els.normalizeWeightsButton.addEventListener("click", normalizeWeights);
  els.runEvaluationButton.addEventListener("click", runAutomaticEvaluation);
  els.downloadReportButton.addEventListener("click", downloadReport);
  els.toggleRawReportButton.addEventListener("click", toggleRawReport);

  [
    els.weightTransformation,
    els.weightTemporal,
    els.weightSalience,
    els.weightTransition,
    els.weightRealism,
    els.weightAesthetic,
  ].forEach((input) => input.addEventListener("input", updateWeightTotal));
}

function init() {
  bindEvents();
  updateWeightTotal();
  resetVideoWorkspace();
  setStatus("Waiting for a video upload.", "idle");
  fetchServerConfig();
}

window.addEventListener("beforeunload", revokeVideoUrl);

init();
