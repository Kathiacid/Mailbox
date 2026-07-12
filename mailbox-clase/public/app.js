import {
  addDoc,
  collection,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
import { db } from "./firebase-config.js";

const form = document.getElementById("questionForm");
const questionInput = document.getElementById("question");
const submitButton = document.getElementById("submitButton");
const message = document.getElementById("message");
const charCount = document.getElementById("charCount");
const navTabs = document.querySelectorAll(".nav-tab");
const publicSections = document.querySelectorAll(".public-section");
const competitionList = document.getElementById("competitionList");

function setMessage(text, type) {
  message.textContent = text;
  message.className = type ? `message ${type}` : "message";
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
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

function updateCharCount() {
  charCount.textContent = questionInput.value.length.toString();
}

function showSection(sectionId) {
  publicSections.forEach((section) => {
    section.classList.toggle("hidden", section.id !== sectionId);
    section.classList.toggle("active", section.id === sectionId);
  });

  navTabs.forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.sectionTarget === sectionId);
  });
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

function renderCompetitionCard(competition) {
  const participants = Array.isArray(competition.participants) ? competition.participants : [];
  const pointsLimit = Number(competition.pointsLimit) || 0;
  const maxScore = pointsLimit > 0
    ? pointsLimit
    : participants.reduce((max, participant) => Math.max(max, Number(participant.score) || 0), 0) || 1;
  const autoWinner = competition.status === "active" ? getAutomaticWinnerName(participants, pointsLimit) : "";
  const winnerName = competition.status === "finished" ? competition.winner : autoWinner;
  const statusLabel = competition.status === "finished"
    ? "Finalizada"
    : winnerName
      ? "Meta completada"
      : "En curso";
  const winnerLabel = competition.status === "finished" ? "Ganador" : "Ganador automatico";
  const winnerHtml = winnerName
    ? `<p class="competition-winner">${winnerLabel}: <strong>${escapeHtml(winnerName)}</strong></p>`
    : "";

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

  return `
    <article class="card competition-card">
      <div class="competition-card-header">
        <div>
          <p class="question-name">${escapeHtml(competition.title || "Competencia")}</p>
          <p class="question-date">${escapeHtml(statusLabel)} · ${escapeHtml(formatDate(competition.createdAt))}</p>
        </div>
      </div>
      ${winnerHtml}
      <div class="competition-participants">
        ${participantsHtml}
      </div>
    </article>
  `;
}

questionInput.addEventListener("input", updateCharCount);

navTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    showSection(tab.dataset.sectionTarget);
  });
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  setMessage("", "");

  const question = questionInput.value.trim();

  if (question.length < 5 || question.length > 1000) {
    setMessage("La pregunta debe tener entre 5 y 1000 caracteres.", "error");
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = "Enviando...";

  try {
    await addDoc(collection(db, "questions"), {
      question,
      createdAt: serverTimestamp()
    });

    form.reset();
    updateCharCount();
    setMessage("Pregunta enviada de forma anonima.", "success");
  } catch (error) {
    console.error("Error al guardar la pregunta:", error);
    setMessage("No se pudo enviar la pregunta. Revisa la conexion o Firebase.", "error");
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Enviar pregunta";
  }
});

function listenForCompetitions() {
  const competitionsQuery = query(collection(db, "competitions"), orderBy("createdAt", "desc"));

  onSnapshot(
    competitionsQuery,
    (snapshot) => {
      competitionList.innerHTML = "";

      if (snapshot.empty) {
        competitionList.innerHTML = '<div class="card empty-state">Todavia no hay competencias publicadas.</div>';
        return;
      }

      snapshot.forEach((competitionDoc) => {
        const wrapper = document.createElement("div");
        wrapper.innerHTML = renderCompetitionCard(competitionDoc.data());
        competitionList.appendChild(wrapper.firstElementChild);
      });
    },
    (error) => {
      console.error("Error al cargar competencias:", error);
      competitionList.innerHTML = '<div class="card empty-state">No se pudieron cargar las competencias.</div>';
    }
  );
}

updateCharCount();
showSection("questionsSection");
listenForCompetitions();
