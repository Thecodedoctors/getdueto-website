/*
 * The waiting-list forms. Each sends one email address to Dueto's own database and
 * nothing else. There is no tracking here and nothing is kept in the browser.
 */
(function () {
  'use strict';

  var MESSAGES = {
    sending: 'Adding you…',
    invalid: "That doesn't look like an email address. Could you check it?",
    failed: "We couldn't add you just now. Please try again in a little while, or email {email} and we will add you by hand.",
    doneTitle: 'You are on the list.',
    doneBody: 'We will write to {address} once, when Dueto is ready.',
  };

  var forms = Array.prototype.slice.call(document.querySelectorAll('form[data-waitlist]'));

  function looksLikeEmail(text) {
    return text.length <= 254 && /^[^@\s]+@[^@\s.]+(\.[^@\s.]+)+$/.test(text);
  }

  /** Swaps every form on the page for a thank-you, so nobody is asked twice. */
  function showDone(address) {
    forms.forEach(function (form, index) {
      var done = document.createElement('div');
      done.className = 'join-done';
      var text = document.createElement('p');
      var title = document.createElement('b');
      title.textContent = MESSAGES.doneTitle;
      text.appendChild(title);
      text.appendChild(document.createTextNode(MESSAGES.doneBody.replace('{address}', address)));
      done.appendChild(text);
      // Only the form the person used announces itself to a screen reader.
      if (form.dataset.used === 'yes') {
        done.setAttribute('role', 'status');
        done.tabIndex = -1;
      }
      form.replaceWith(done);
      if (form.dataset.used === 'yes') done.focus({ preventScroll: true });
      forms[index] = null;
    });
  }

  function send(form, address) {
    var controller = new AbortController();
    var timer = setTimeout(function () {
      controller.abort();
    }, 12000);

    return fetch(form.dataset.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: form.dataset.key,
        Authorization: 'Bearer ' + form.dataset.key,
      },
      body: JSON.stringify({ p_email: address }),
      signal: controller.signal,
    })
      .then(function (response) {
        if (!response.ok) throw new Error('status ' + response.status);
        return response.json();
      })
      .then(function (answer) {
        return answer && answer.status;
      })
      .finally(function () {
        clearTimeout(timer);
      });
  }

  forms.forEach(function (form) {
    var input = form.querySelector('input[type="email"]');
    var trap = form.querySelector('input[name="website"]');
    var button = form.querySelector('button');
    var status = form.querySelector('.join-status');
    var buttonText = button.textContent;

    function say(message, isError) {
      status.textContent = message;
      status.classList.toggle('is-error', Boolean(isError));
      if (isError) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    }

    input.addEventListener('input', function () {
      if (status.classList.contains('is-error')) say('', false);
    });

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (button.disabled) return;

      var address = input.value.trim();
      if (!looksLikeEmail(address)) {
        say(MESSAGES.invalid, true);
        input.focus();
        return;
      }

      form.dataset.used = 'yes';

      // A real person never fills this in, because they cannot see it. A program
      // that does is thanked and ignored.
      if (trap && trap.value !== '') {
        showDone(address);
        return;
      }

      button.disabled = true;
      button.textContent = MESSAGES.sending;
      say('', false);

      send(form, address)
        .then(function (result) {
          if (result === 'ok') {
            showDone(address);
            return;
          }
          button.disabled = false;
          button.textContent = buttonText;
          if (result === 'invalid') {
            say(MESSAGES.invalid, true);
            input.focus();
          } else {
            say(MESSAGES.failed.replace('{email}', form.dataset.email), true);
          }
        })
        .catch(function () {
          button.disabled = false;
          button.textContent = buttonText;
          say(MESSAGES.failed.replace('{email}', form.dataset.email), true);
        });
    });
  });
})();
