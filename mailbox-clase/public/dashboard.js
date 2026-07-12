import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
import { db } from "./firebase-config.js";

const ADMIN_PASSWORD = "454";
const SESSION_KEY = "mailboxAdminLoggedIn";

const loginView = document.getElementById("loginView");
const dashboardView = document.getElementById("dashboardView");
const loginForm = document.getElementById("loginForm");
const passwordInput = document.getElementById("password");
const loginMessage = document.getElementById("loginMessage");
const dashboardMessage = document.getElementById("dashboardMessage");
const questionsList = document.getElementById("questionsList");
const questionCount = document.getElementById("questionCount");
const logoutButton = document.getElementById("logoutButton");

const competitionForm = document.getElementById("competitionForm");
const competitionTitleInput = document.getElementById("competitionTitle");
const competitionStatusInput = document.getElementById("competitionStatus");
const competitionLimitInput = document.getElementById("competitionLimit");
const competitionWinnerInput = document.getElementById("competitionWinner");
const competitionParticipantsInput = document.getElementById("competitionParticipants");
const limitField = document.getElementById("limitField");
const winnerField = document.getElementById("winnerField");
const competitionMessage = document.getElementById("competitionMessage");
const competitionSubmitButton = document.getElementById("competitionSubmitButton");
const winnersList = document.getElementById("winnersList");
const adminCompetitionList = document.getElementById("adminCompetitionList");

let unsubscribeQuestions = null;
let unsubscribeCompetitions = null;

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function setMessage(element, text, type) {
  element.textContent = text;
  element.className = type ? `message ${type}` : "message";
}

function formatDate(timestamp) {
  if (!timestamp) {
    return "Fecha pendiente";
  }

  return timestamp.toDate().toLocaleString("es-CL", {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

function parseParticipants(rawValue) {
  return rawValue
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [namePart, scorePart = "0"] = line.split("|");
      const name = namePart ? namePart.trim() : "";
      const score = Number.parseInt(scorePart.trim(), 10);

      return {
        name,
        score: Number.isFinite(score) ? score : 0
      };
    })
    .filter((participant) => participant.name);
}

function clearListeners() {
  if (unsubscribeQuestions) {
    unsubscribeQuestions();
    unsubscribeQuestions = null;
  }

  if (unsubscribeCompetitions) {
    unsubscribeCompetitions();
    unsubscribeCompetitions = null;
  }
}

function getAutomaticWinnerName(participants, pointsLimit) {
  const numericLimit = Number(pointsLimit) || 0;
  if (numericLimit <= 0) {
    return "";
  }

  const eligible = participants
    .filter((participant) => (Number(participant.score) || 0) >= numericLimit)
    .sort((left, right) => (Number(right.score) || 0) - (Number(left.score) || 0));

  return eligible.length > 0 ? eligible[0].name : "";
}

function toggleWinnerField() {
  const shouldShow = competitionStatusInput.value === "finished";
  limitField.classList.toggle("hidden", shouldShow);
  winnerField.classList.toggle("hidden", !shouldShow);
  competitionWinnerInput.required = shouldShow;
  competitionLimitInput.required = !shouldShow;
  if (!shouldShow) {
    competitionWinnerInput.value = "";
    return;
  }
  competitionLimitInput.value = "";
}

function showLogin() {
  loginView.classList.remove("hidden");
  dashboardView.classList.add("hidden");
  clearListeners();
}

function showDashboard() {
  loginView.classList.add("hidden");
  dashboardView.classList.remove("hidden");
  listenForQuestions();
  listenForCompetitions();
  toggleWinnerField();
}

function renderQuestions(snapshot) {
  questionsList.innerHTML = "";
  questionCount.textContent = `${snapshot.size} pregunta${snapshot.size === 1 ? "" : "s"} guardada${snapshot.size === 1 ? "" : "s"}.`;

  if (snapshot.empty) {
    questionsList.innerHTML = '<div class="card empty-state">No hay preguntas guardadas todavia.</div>';
    return;
  }

  snapshot.forEach((questionDoc) => {
    const data = questionDoc.data();
    const article = document.createElement("article");
    article.className = "card question-card";
    article.innerHTML = `
      <div class="question-meta">
        <div>
          <p class="question-name">Pregunta anonima</p>
          <p class="question-date">${escapeHtml(formatDate(data.createdAt))}</p>
        </div>
        <button class="button danger-button" type="button" data-question-id="${escapeHtml(questionDoc.id)}">Eliminar</button>
      </div>
      <p class="question-text">${escapeHtml(data.question || "")}</p>
    `;
    questionsList.appendChild(article);
  });
}

function renderCompetitionPublicBlock(data) {
  const participants = Array.isArray(data.participants) ? data.participants : [];
  const pointsLimit = Number(data.pointsLimit) || 0;
  const maxScore = pointsLimit > 0
    ? pointsLimit
    : participants.reduce((max, participant) => Math.max(max, Number(participant.score) || 0), 0) || 1;
  const autoWinner = data.status === "active" ? getAutomaticWinnerName(participants, pointsLimit) : "";
  const participantsHtml = participants.length === 0
    ? '<p class="helper helper-left">Sin participantes registrados.</p>'
    : participants.map((participant) => {
        const score = Number(participant.score) || 0;
        const percentage = Math.min((score / maxScore) * 100, 100);

        return `
          <div class="competition-participant">
            <div class="competitor-header">
              <p class="competitor-name">${escapeHtml(participant.name || "Participante")}</p>
              <span class="competitor-score">${escapeHtml(String(score))}${pointsLimit > 0 ? ` / ${escapeHtml(String(pointsLimit))}` : ""} pts</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width: ${percentage}%"></div>
            </div>
          </div>
        `;
      }).join("");

  const winnerName = data.status === "finished" ? data.winner : autoWinner;
  const winnerLabel = data.status === "finished" ? "Ganador" : "Ganador automatico";
  const winnerHtml = winnerName
    ? `<p class="competition-winner">${winnerLabel}: <strong>${escapeHtml(winnerName)}</strong></p>`
    : "";

  return `
    <div class="competition-participants">
      ${winnerHtml}
      ${participantsHtml}
    </div>
  `;
}

function renderCompetitions(snapshot) {
  winnersList.innerHTML = "";
  adminCompetitionList.innerHTML = "";

  if (snapshot.empty) {
    winnersList.innerHTML = '<div class="card empty-state">Todavia no hay competencias finalizadas.</div>';
    adminCompetitionList.innerHTML = '<div class="card empty-state">No hay competencias registradas.</div>';
    return;
  }

  let hasFinishedCompetition = false;

  snapshot.forEach((competitionDoc) => {
    const data = competitionDoc.data();
    const participants = Array.isArray(data.participants) ? data.participants : [];
    const autoWinner = data.status === "active" ? getAutomaticWinnerName(participants, data.pointsLimit) : "";
    const winnerName = data.status === "finished" ? data.winner : autoWinner;
    const statusLabel = data.status === "finished"
      ? "Finalizada"
      : winnerName
        ? "Meta completada"
        : "En curso";

    if (data.status === "finished" || winnerName) {
      hasFinishedCompetition = true;
      const winnerListHtml = participants.length === 0
        ? '<p class="helper helper-left">Sin alumnos registrados.</p>'
        : `
          <div class="winner-student-list">
            ${participants.map((participant) => {
              const isWinner = participant.name === winnerName;
              return `
                <div class="winner-student${isWinner ? " is-winner" : ""}">
                  <span>${escapeHtml(participant.name || "Alumno")}</span>
                  <strong>${escapeHtml(String(Number(participant.score) || 0))} pts</strong>
                </div>
              `;
            }).join("")}
          </div>
        `;
      const winnerCard = document.createElement("article");
      winnerCard.className = "card winner-card";
      winnerCard.innerHTML = `
        <span class="winner-rank">${escapeHtml(data.title || "Competencia")}</span>
        <h3>${escapeHtml(winnerName || "Sin ganador informado")}</h3>
        <p>${data.status === "finished" ? "Competencia finalizada" : "Meta completada automaticamente"}</p>
        ${winnerListHtml}
        <span class="winner-date">${escapeHtml(formatDate(data.createdAt))}</span>
      `;
      winnersList.appendChild(winnerCard);
    }

    const article = document.createElement("article");
    article.className = "card competition-card";
    article.innerHTML = `
      <div class="question-meta">
        <div>
          <p class="question-name">${escapeHtml(data.title || "Competencia")}</p>
          <p class="question-date">${escapeHtml(statusLabel)} · ${escapeHtml(formatDate(data.createdAt))}</p>
        </div>
        <button class="button danger-button delete-competition" type="button" data-competition-id="${escapeHtml(competitionDoc.id)}">Eliminar</button>
      </div>
      ${renderCompetitionPublicBlock(data)}
    `;
    adminCompetitionList.appendChild(article);
  });

  if (!hasFinishedCompetition) {
    winnersList.innerHTML = '<div class="card empty-state">Todavia no hay competencias finalizadas con ganador.</div>';
  }
}

function listenForQuestions() {
  if (unsubscribeQuestions) {
    return;
  }

  const questionsQuery = query(collection(db, "questions"), orderBy("createdAt", "desc"));
  unsubscribeQuestions = onSnapshot(
    questionsQuery,
    renderQuestions,
    (error) => {
      console.error("Error al escuchar preguntas:", error);
      setMessage(dashboardMessage, "No se pudieron cargar las preguntas desde Firebase.", "error");
    }
  );
}

function listenForCompetitions() {
  if (unsubscribeCompetitions) {
    return;
  }

  const competitionsQuery = query(collection(db, "competitions"), orderBy("createdAt", "desc"));
  unsubscribeCompetitions = onSnapshot(
    competitionsQuery,
    renderCompetitions,
    (error) => {
      console.error("Error al escuchar competencias:", error);
      setMessage(competitionMessage, "No se pudieron cargar las competencias.", "error");
    }
  );
}

loginForm.addEventListener("submit", (event) => {
  event.preventDefault();
  setMessage(loginMessage, "", "");

  if (passwordInput.value === ADMIN_PASSWORD) {
    sessionStorage.setItem(SESSION_KEY, "true");
    passwordInput.value = "";
    showDashboard();
    return;
  }

  setMessage(loginMessage, "Clave incorrecta.", "error");
});

logoutButton.addEventListener("click", () => {
  sessionStorage.removeItem(SESSION_KEY);
  setMessage(dashboardMessage, "", "");
  setMessage(competitionMessage, "", "");
  showLogin();
});

competitionStatusInput.addEventListener("change", toggleWinnerField);

questionsList.addEventListener("click", async (event) => {
  const deleteButton = event.target.closest("[data-question-id]");

  if (!deleteButton) {
    return;
  }

  const questionId = deleteButton.dataset.questionId;
  const shouldDelete = confirm("Eliminar esta pregunta?");

  if (!shouldDelete) {
    return;
  }

  deleteButton.disabled = true;
  deleteButton.textContent = "Eliminando...";
  setMessage(dashboardMessage, "", "");

  try {
    await deleteDoc(doc(db, "questions", questionId));
    setMessage(dashboardMessage, "Pregunta eliminada correctamente.", "success");
  } catch (error) {
    console.error("Error al eliminar la pregunta:", error);
    setMessage(dashboardMessage, "No se pudo eliminar la pregunta desde Firebase.", "error");
    deleteButton.disabled = false;
    deleteButton.textContent = "Eliminar";
  }
});

competitionForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setMessage(competitionMessage, "", "");

  const title = competitionTitleInput.value.trim();
  const status = competitionStatusInput.value;
  const winner = competitionWinnerInput.value.trim();
  const pointsLimit = Number.parseInt(competitionLimitInput.value.trim(), 10);
  const participants = parseParticipants(competitionParticipantsInput.value);
  const automaticWinner = status === "active" ? getAutomaticWinnerName(participants, pointsLimit) : "";

  if (!title) {
    setMessage(competitionMessage, "Ingresa un nombre para la competencia.", "error");
    return;
  }

  if (status === "active" && (!Number.isFinite(pointsLimit) || pointsLimit <= 0)) {
    setMessage(competitionMessage, "Ingresa un puntaje limite valido para la competencia en curso.", "error");
    return;
  }

  if (status === "finished" && !winner) {
    setMessage(competitionMessage, "Ingresa el ganador de la competencia finalizada.", "error");
    return;
  }

  competitionSubmitButton.disabled = true;
  competitionSubmitButton.textContent = "Guardando...";

  try {
    await addDoc(collection(db, "competitions"), {
      title,
      status,
      winner: status === "finished" ? winner : automaticWinner,
      pointsLimit: status === "active" ? pointsLimit : null,
      participants,
      createdAt: serverTimestamp()
    });

    competitionForm.reset();
    competitionStatusInput.value = "active";
    toggleWinnerField();
    setMessage(competitionMessage, "Competencia guardada correctamente.", "success");
  } catch (error) {
    console.error("Error al guardar competencia:", error);
    setMessage(competitionMessage, "No se pudo guardar la competencia en Firebase.", "error");
  } finally {
    competitionSubmitButton.disabled = false;
    competitionSubmitButton.textContent = "Guardar competencia";
  }
});

adminCompetitionList.addEventListener("click", async (event) => {
  const deleteButton = event.target.closest(".delete-competition");

  if (!deleteButton) {
    return;
  }

  const competitionId = deleteButton.dataset.competitionId;
  const shouldDelete = confirm("Eliminar esta competencia?");

  if (!shouldDelete) {
    return;
  }

  deleteButton.disabled = true;
  deleteButton.textContent = "Eliminando...";
  setMessage(competitionMessage, "", "");

  try {
    await deleteDoc(doc(db, "competitions", competitionId));
    setMessage(competitionMessage, "Competencia eliminada correctamente.", "success");
  } catch (error) {
    console.error("Error al eliminar competencia:", error);
    setMessage(competitionMessage, "No se pudo eliminar la competencia.", "error");
    deleteButton.disabled = false;
    deleteButton.textContent = "Eliminar";
  }
});

if (sessionStorage.getItem(SESSION_KEY) === "true") {
  showDashboard();
} else {
  showLogin();
}
