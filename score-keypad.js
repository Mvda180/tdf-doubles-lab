"use strict";

const ScoreKeypad = (function () {
  const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9, "clear", 0, "back"];

  function field(id, name, label, confirm, enabled = true) {
    const disabled = enabled ? "" : " disabled";
    return `<div class="score-entry-score">
      <label for="${id}">${label}</label>
      <div class="score-entry-input">
        <input id="${id}" name="${name}" type="text" inputmode="none" pattern="[0-9]{1,3}" maxlength="3" autocomplete="off" data-score-input required${disabled}>
        <button class="button primary score-enter" type="submit" aria-label="${confirm}"${disabled}><span aria-hidden="true">↵</span></button>
      </div>
    </div>`;
  }

  function keys(enabled = true) {
    const disabled = enabled ? "" : " disabled";
    return `<div class="score-keypad" role="group" aria-label="Numeriek toetsenbord">${digits.map(key => {
      const accessible = key === "clear" ? ' aria-label="Score wissen"' :
        key === "back" ? ' aria-label="Laatste cijfer wissen"' : "";
      const label = key === "clear" ? "C" : key === "back" ? "⌫" : key;
      return `<button type="button" class="button" data-score-key="${key}"${accessible}${disabled}>${label}</button>`;
    }).join("")}</div>`;
  }

  document.addEventListener("click", event => {
    const button = event.target.closest("button[data-score-key]");
    if (!button || button.disabled) return;
    const input = button.form?.querySelector("[data-score-input]");
    if (!input || input.disabled) return;
    const { scoreKey } = button.dataset;
    if (scoreKey === "clear") input.value = "";
    else if (scoreKey === "back") input.value = input.value.slice(0, -1);
    else if (input.value.length < input.maxLength) {
      input.value = (input.value + scoreKey).replace(/^0+(?=\d)/, "");
    }
    const error = button.form.querySelector("[data-score-error]");
    if (error) error.textContent = "";
  });

  return { field, keys };
})();
