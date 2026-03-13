const lr = 0.03;
const NS = "http://www.w3.org/2000/svg";
const NODE_R = 34;

function round2(x) {
  return Math.round((Number(x) + Number.EPSILON) * 100) / 100;
}

function add2(...nums) {
  return round2(nums.reduce((sum, n) => sum + Number(n), 0));
}

function mul2(a, b) {
  return round2(Number(a) * Number(b));
}

let w = {
  w1: round2(Math.random()),
  w2: round2(Math.random()),
  w3: round2(Math.random()),
  w4: round2(Math.random()),
  w5: round2(Math.random()),
  w6: round2(Math.random()),
  w7: round2(Math.random()),
  w8: round2(Math.random())
};

let b = {
  b1: round2(Math.random()),
  b2: round2(Math.random()),
  b3: round2(Math.random())
};

let networkUI = null;
let isAnimating = false;

function relu(x) {
  return round2(Math.max(0, Number(x)));
}

function formatValue(v) {
  if (!Number.isFinite(v)) return "";
  if (Math.abs(v) >= 100 || Number.isInteger(v)) return String(v);
  return Number(v).toFixed(2).replace(/\.00$/, "");
}

function getData() {
  const rows = document.querySelectorAll("#dataTable tr");
  const data = [];

  for (let i = 1; i < rows.length; i++) {
    const inputs = rows[i].querySelectorAll("input");
    const vals = [...inputs].map(x => x.value.trim());

    if (vals.every(v => v !== "")) {
      data.push({
        rowIndex: i,
        x1: round2(parseFloat(vals[0])),
        x2: round2(parseFloat(vals[1])),
        x3: round2(parseFloat(vals[2])),
        y: round2(parseFloat(vals[3]))
      });
    }
  }

  return data.filter(d => [d.x1, d.x2, d.x3, d.y].every(Number.isFinite));
}

function computeForward(d) {
  const x1w1 = mul2(d.x1, w.w1);
  const x2w3 = mul2(d.x2, w.w3);
  const x3w5 = mul2(d.x3, w.w5);
  const z1 = add2(x1w1, x2w3, x3w5, b.b1);
  const h1 = relu(z1);

  const x1w2 = mul2(d.x1, w.w2);
  const x2w4 = mul2(d.x2, w.w4);
  const x3w6 = mul2(d.x3, w.w6);
  const z2 = add2(x1w2, x2w4, x3w6, b.b2);
  const h2 = relu(z2);

  const h1w7 = mul2(h1, w.w7);
  const h2w8 = mul2(h2, w.w8);
  const z3 = add2(h1w7, h2w8, b.b3);
  const o = relu(z3);

  return {
    x1w1, x2w3, x3w5,
    x1w2, x2w4, x3w6,
    h1w7, h2w8,
    z1, z2, z3, h1, h2, o
  };
}

function updateLoss() {
  const data = getData();
  let loss = 0;

  data.forEach(d => {
    const { o } = computeForward(d);
    const diff = round2(o - d.y);
    const sampleLoss = round2(diff * diff);
    loss = round2(loss + sampleLoss);
  });

  const avgLoss = data.length ? round2(loss / data.length) : 0;
  document.getElementById("loss").innerText = avgLoss.toFixed(2);
}

function clearNeuronValues() {
  if (!networkUI) return;
  [...networkUI.inputValues, ...networkUI.hiddenValues, networkUI.outputValue].forEach(t => {
    t.textContent = "";
    t.classList.remove("node-value-small", "node-value-xsmall");
  });
}

function setNodeLines(textEl, values) {
  const lines = Array.isArray(values) ? values : [values];
  const displayLines = lines.filter(v => v !== "" && v !== null && v !== undefined).map(formatValue);

  textEl.innerHTML = "";
  textEl.classList.remove("node-value-small", "node-value-xsmall");
  if (!displayLines.length) return;

  if (displayLines.length >= 3) textEl.classList.add("node-value-xsmall");
  else if (displayLines.length === 2) textEl.classList.add("node-value-small");

  const cx = Number(textEl.dataset.cx);
  const cy = Number(textEl.dataset.cy);
  const lineHeight = displayLines.length >= 3 ? 12 : 16;
  const startY = cy - ((displayLines.length - 1) * lineHeight) / 2 + 5;

  displayLines.forEach((line, idx) => {
    const tspan = document.createElementNS(NS, "tspan");
    tspan.setAttribute("x", cx);
    tspan.setAttribute("y", startY + idx * lineHeight);
    tspan.textContent = line;
    textEl.appendChild(tspan);
  });
}

function setForwardStatus(text) {
  document.getElementById("forwardLog").textContent = text;
}

function setBackpropStatus(text) {
  document.getElementById("backpropLog").textContent = text;
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function reverseLine(lineObj) {
  return {
    x1: lineObj.x2,
    y1: lineObj.y2,
    x2: lineObj.x1,
    y2: lineObj.y1
  };
}

function animateLine(lineObj, duration = 700, cssClass = "signal-dot") {
  const svg = document.getElementById("network");
  const glow = document.createElementNS(NS, "circle");
  glow.setAttribute("r", 6);
  glow.setAttribute("class", cssClass);
  svg.appendChild(glow);

  return new Promise(resolve => {
    const start = performance.now();

    function frame(now) {
      const p = Math.min((now - start) / duration, 1);
      const x = lineObj.x1 + (lineObj.x2 - lineObj.x1) * p;
      const y = lineObj.y1 + (lineObj.y2 - lineObj.y1) * p;
      glow.setAttribute("cx", x);
      glow.setAttribute("cy", y);

      if (p < 1) requestAnimationFrame(frame);
      else {
        glow.remove();
        resolve();
      }
    }

    requestAnimationFrame(frame);
  });
}

async function animateGroup(lines, duration = 700, cssClass = "signal-dot") {
  await Promise.all(lines.map(line => animateLine(line, duration, cssClass)));
}

function setBusy(flag) {
  isAnimating = flag;
  document.querySelectorAll("button").forEach(btn => btn.disabled = flag);
}

async function forward() {
  if (isAnimating) return;
  const data = getData();
  if (!data.length) {
    alert("请先至少完整填写一行数据。\nPlease fill in at least one complete row.");
    return;
  }

  setBusy(true);
  try {
    drawNetwork();
    clearNeuronValues();
    updateLoss();

    setNodeLines(networkUI.inputValues[0], data.map(d => d.x1));
    setNodeLines(networkUI.inputValues[1], data.map(d => d.x2));
    setNodeLines(networkUI.inputValues[2], data.map(d => d.x3));

    const hidden1Values = [];
    const hidden2Values = [];
    const outputValues = [];
    const logLines = [];

    setForwardStatus(`Forward samples: ${data.length}\n\nStep 1: input values are shown in the input layer...`);
    await sleep(200);

    for (const d of data) {
      const result = computeForward(d);

      setForwardStatus(
        `Forward samples: ${data.length}\n` +
        `Current row: ${d.rowIndex}\n` +
        `Input  : [${formatValue(d.x1)}, ${formatValue(d.x2)}, ${formatValue(d.x3)}]\n` +
        `Target : ${formatValue(d.y)}\n\n` +
        `Step 2: row ${d.rowIndex} flows from input layer to hidden layer...`
      );

      await animateGroup(networkUI.inputHiddenLines, 650, "signal-dot");

      hidden1Values.push(result.h1);
      hidden2Values.push(result.h2);
      setNodeLines(networkUI.hiddenValues[0], hidden1Values);
      setNodeLines(networkUI.hiddenValues[1], hidden2Values);

      setForwardStatus(
        `Forward samples: ${data.length}\n` +
        `Current row: ${d.rowIndex}\n` +
        `Hidden values:\n` +
        `h1 = ${formatValue(result.h1)}\n` +
        `h2 = ${formatValue(result.h2)}\n\n` +
        `Step 3: row ${d.rowIndex} flows from hidden layer to output layer...`
      );

      await sleep(120);
      await animateGroup(networkUI.hiddenOutputLines, 650, "signal-dot");

      outputValues.push(result.o);
      setNodeLines(networkUI.outputValue, outputValues);

      logLines.push(
        `row ${d.rowIndex}: input=[${formatValue(d.x1)}, ${formatValue(d.x2)}, ${formatValue(d.x3)}], hidden=[${formatValue(result.h1)}, ${formatValue(result.h2)}], output=${formatValue(result.o)}, target=${formatValue(d.y)}`
      );
      await sleep(180);
    }

    setForwardStatus(`Forward finished.\nDisplayed rows: ${data.map(d => d.rowIndex).join(", ")}\n\n${logLines.join("\n")}`);
  } finally {
    setBusy(false);
  }
}

function applyTrainingStep(sample) {
  const { z1, z2, z3, h1, h2, o } = computeForward(sample);
  const diffOut = round2(o - sample.y);
  const dLoss_do = round2(2 * diffOut);
  const dReluOut = z3 > 0 ? 1 : 0;
  const gradOut = round2(dLoss_do * dReluOut);

  const old = {
    ...w,
    ...b
  };

  const gradW7 = mul2(gradOut, h1);
  const gradW8 = mul2(gradOut, h2);
  const gradB3 = gradOut;

  w.w7 = round2(w.w7 - mul2(lr, gradW7));
  w.w8 = round2(w.w8 - mul2(lr, gradW8));
  b.b3 = round2(b.b3 - mul2(lr, gradB3));

  const gradH1 = round2(mul2(gradOut, old.w7) * (z1 > 0 ? 1 : 0));
  const gradH2 = round2(mul2(gradOut, old.w8) * (z2 > 0 ? 1 : 0));

  const gradW1 = mul2(gradH1, sample.x1);
  const gradW3 = mul2(gradH1, sample.x2);
  const gradW5 = mul2(gradH1, sample.x3);
  const gradB1 = gradH1;

  const gradW2 = mul2(gradH2, sample.x1);
  const gradW4 = mul2(gradH2, sample.x2);
  const gradW6 = mul2(gradH2, sample.x3);
  const gradB2 = gradH2;

  w.w1 = round2(w.w1 - mul2(lr, gradW1));
  w.w3 = round2(w.w3 - mul2(lr, gradW3));
  w.w5 = round2(w.w5 - mul2(lr, gradW5));
  b.b1 = round2(b.b1 - mul2(lr, gradB1));

  w.w2 = round2(w.w2 - mul2(lr, gradW2));
  w.w4 = round2(w.w4 - mul2(lr, gradW4));
  w.w6 = round2(w.w6 - mul2(lr, gradW6));
  b.b2 = round2(b.b2 - mul2(lr, gradB2));

  return {
    forward: { z1, z2, z3, h1, h2, o },
    diffOut,
    dLoss_do,
    gradOut,
    gradH1,
    gradH2,
    old,
    updated: {
      ...w,
      ...b
    }
  };
}

function buildBackpropSummary(sample, result) {
  return [
    `row ${sample.rowIndex}: y_hat=${result.forward.o.toFixed(2)}, target=${sample.y.toFixed(2)}`,
    `output gradient = ${result.gradOut.toFixed(2)}`,
    `hidden gradients = [${result.gradH1.toFixed(2)}, ${result.gradH2.toFixed(2)}]`,
    "",
    `w7: ${result.old.w7.toFixed(2)} -> ${w.w7.toFixed(2)}`,
    `w8: ${result.old.w8.toFixed(2)} -> ${w.w8.toFixed(2)}`,
    `b3: ${result.old.b3.toFixed(2)} -> ${b.b3.toFixed(2)}`,
    `w1: ${result.old.w1.toFixed(2)} -> ${w.w1.toFixed(2)}`,
    `w2: ${result.old.w2.toFixed(2)} -> ${w.w2.toFixed(2)}`,
    `w3: ${result.old.w3.toFixed(2)} -> ${w.w3.toFixed(2)}`,
    `w4: ${result.old.w4.toFixed(2)} -> ${w.w4.toFixed(2)}`,
    `w5: ${result.old.w5.toFixed(2)} -> ${w.w5.toFixed(2)}`,
    `w6: ${result.old.w6.toFixed(2)} -> ${w.w6.toFixed(2)}`,
    `b1: ${result.old.b1.toFixed(2)} -> ${b.b1.toFixed(2)}`,
    `b2: ${result.old.b2.toFixed(2)} -> ${b.b2.toFixed(2)}`
  ].join("\n");
}

function train() {
  const data = getData();
  if (!data.length) {
    alert("请先至少完整填写一行数据。\nPlease fill in at least one complete row.");
    return;
  }

  const logs = [];
  data.forEach(sample => {
    const result = applyTrainingStep(sample);
    logs.push(buildBackpropSummary(sample, result));
  });

  setBackpropStatus(logs.join("\n\n-------------------------\n\n"));
  drawNetwork();
  updateLoss();
}

async function backpropagation() {
  if (isAnimating) return;
  const data = getData();
  if (!data.length) {
    alert("请先至少完整填写一行数据。\nPlease fill in at least one complete row.");
    return;
  }

  setBusy(true);
  try {
    drawNetwork();
    clearNeuronValues();
    updateLoss();

    setNodeLines(networkUI.inputValues[0], data.map(d => d.x1));
    setNodeLines(networkUI.inputValues[1], data.map(d => d.x2));
    setNodeLines(networkUI.inputValues[2], data.map(d => d.x3));

    const hidden1Values = [];
    const hidden2Values = [];
    const outputValues = [];
    const logs = [];

    for (const sample of data) {
      const resultBefore = computeForward(sample);
      hidden1Values.push(resultBefore.h1);
      hidden2Values.push(resultBefore.h2);
      outputValues.push(resultBefore.o);
      setNodeLines(networkUI.hiddenValues[0], hidden1Values);
      setNodeLines(networkUI.hiddenValues[1], hidden2Values);
      setNodeLines(networkUI.outputValue, outputValues);

      setBackpropStatus(
        `Backpropagation samples: ${data.length}\n` +
        `Current row: ${sample.rowIndex}\n` +
        `Step 1: error is generated at the output node...\n` +
        `y_hat = ${formatValue(resultBefore.o)}, y = ${formatValue(sample.y)}`
      );
      await sleep(180);

      setBackpropStatus(
        `Backpropagation samples: ${data.length}\n` +
        `Current row: ${sample.rowIndex}\n` +
        `Step 2: reverse current flows from output layer to hidden layer...`
      );
      await animateGroup(networkUI.hiddenOutputLines.map(reverseLine), 650, "backprop-dot");

      setBackpropStatus(
        `Backpropagation samples: ${data.length}\n` +
        `Current row: ${sample.rowIndex}\n` +
        `Step 3: reverse current flows from hidden layer to input layer...`
      );
      await animateGroup(networkUI.inputHiddenLines.map(reverseLine), 650, "backprop-dot");

      const trainResult = applyTrainingStep(sample);
      logs.push(buildBackpropSummary(sample, trainResult));

      drawNetwork();
      setNodeLines(networkUI.inputValues[0], data.map(d => d.x1));
      setNodeLines(networkUI.inputValues[1], data.map(d => d.x2));
      setNodeLines(networkUI.inputValues[2], data.map(d => d.x3));
      setNodeLines(networkUI.hiddenValues[0], hidden1Values);
      setNodeLines(networkUI.hiddenValues[1], hidden2Values);
      setNodeLines(networkUI.outputValue, outputValues);
      updateLoss();

      setBackpropStatus(
        `Backpropagation finished for row ${sample.rowIndex}.\n` +
        `Changed weights and biases are already shown on the network lines.\n\n` +
        logs.join("\n\n-------------------------\n\n")
      );
      await sleep(200);
    }
  } finally {
    setBusy(false);
  }
}

function drawNetwork() {
  const svg = document.getElementById("network");
  svg.innerHTML = "";

  function createNode(x, y, color) {
    const circle = document.createElementNS(NS, "circle");
    circle.setAttribute("cx", x);
    circle.setAttribute("cy", y);
    circle.setAttribute("r", NODE_R);
    circle.setAttribute("fill", color);
    circle.setAttribute("class", "neuron");
    svg.appendChild(circle);

    const value = document.createElementNS(NS, "text");
    value.setAttribute("x", x);
    value.setAttribute("y", y + 5);
    value.setAttribute("text-anchor", "middle");
    value.setAttribute("class", "node-value");
    value.dataset.cx = x;
    value.dataset.cy = y;
    svg.appendChild(value);

    return { x, y, circle, value };
  }

  function addText(x, y, text, className = "layer-label") {
    const t = document.createElementNS(NS, "text");
    t.setAttribute("x", x);
    t.setAttribute("y", y);
    t.setAttribute("text-anchor", "middle");
    t.setAttribute("class", className);
    t.textContent = text;
    svg.appendChild(t);
    return t;
  }

  function createLine(a, c, wName, bValue) {
    const dx = c.x - a.x;
    const dy = c.y - a.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    const ux = dx / len;
    const uy = dy / len;

    const x1 = a.x + ux * NODE_R;
    const y1 = a.y + uy * NODE_R;
    const x2 = c.x - ux * NODE_R;
    const y2 = c.y - uy * NODE_R;

    const line = document.createElementNS(NS, "line");
    line.setAttribute("x1", x1);
    line.setAttribute("y1", y1);
    line.setAttribute("x2", x2);
    line.setAttribute("y2", y2);
    line.setAttribute("class", "network-line");
    svg.appendChild(line);

    const mx = x1 + (x2 - x1) / 3;
    const my = y1 + (y2 - y1) / 3;

    const text = document.createElementNS(NS, "text");
    text.setAttribute("x", mx);
    text.setAttribute("y", my);
    text.setAttribute("text-anchor", "middle");
    text.setAttribute("dominant-baseline", "middle");
    text.setAttribute("class", "weight-label");

    const tspanW = document.createElementNS(NS, "tspan");
    tspanW.setAttribute("fill", "#1d4ed8");
    tspanW.textContent = w[wName].toFixed(2);

    const tspanComma = document.createElementNS(NS, "tspan");
    tspanComma.setAttribute("fill", "#333333");
    tspanComma.textContent = ",";

    const tspanB = document.createElementNS(NS, "tspan");
    tspanB.setAttribute("fill", "#e11d48");
    tspanB.textContent = Number(bValue).toFixed(2);

    text.appendChild(tspanW);
    text.appendChild(tspanComma);
    text.appendChild(tspanB);
    svg.appendChild(text);

    return { line, x1, y1, x2, y2 };
  }

  const inputColor = "#4CAF50";
  const hiddenColor = "#2196F3";
  const outputColor = "#FF9800";

  const input = [
    createNode(100, 80, inputColor),
    createNode(100, 200, inputColor),
    createNode(100, 320, inputColor)
  ];

  addText(50, 82, "x1", "feature-label");
  addText(50, 202, "x2", "feature-label");
  addText(50, 322, "x3", "feature-label");

  const hidden = [
    createNode(300, 140, hiddenColor),
    createNode(300, 260, hiddenColor)
  ];

  const output = createNode(460, 200, outputColor);

  const inputHiddenLines = [
    createLine(input[0], hidden[0], "w1", b.b1),
    createLine(input[0], hidden[1], "w2", b.b2),
    createLine(input[1], hidden[0], "w3", b.b1),
    createLine(input[1], hidden[1], "w4", b.b2),
    createLine(input[2], hidden[0], "w5", b.b1),
    createLine(input[2], hidden[1], "w6", b.b2)
  ];

  const hiddenOutputLines = [
    createLine(hidden[0], output, "w7", b.b3),
    createLine(hidden[1], output, "w8", b.b3)
  ];

  addText(100, 40, "Input Layer");
  addText(300, 40, "Hidden Layer");
  addText(460, 40, "Output Layer");

  networkUI = {
    inputNodes: input,
    hiddenNodes: hidden,
    outputNode: output,
    inputValues: input.map(n => n.value),
    hiddenValues: hidden.map(n => n.value),
    outputValue: output.value,
    inputHiddenLines,
    hiddenOutputLines
  };
}

drawNetwork();
updateLoss();
setForwardStatus("");
setBackpropStatus("");
