(function () {
  "use strict";

  var forms = Array.prototype.slice.call(document.querySelectorAll("[data-lb-contact-form]"));
  if (!forms.length) return;

  var endpoint = "https://basin-site-insights.basin-site-insights.workers.dev/v1/contact";

  function clean(value, max) {
    return String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
  }

  function cleanMultiline(value, max) {
    return String(value || "")
      .replace(/\r\n?/g, "\n")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
      .slice(0, max);
  }

  function safeReferrerHost() {
    if (!document.referrer) return "";
    try {
      return new URL(document.referrer, location.href).hostname;
    } catch (_) {
      return "";
    }
  }

  function campaign() {
    if (window.lbInsightsCampaign) return window.lbInsightsCampaign;
    var params = new URLSearchParams(location.search);
    return {
      source: clean(params.get("utm_source"), 100),
      medium: clean(params.get("utm_medium"), 100),
      campaign: clean(params.get("utm_campaign"), 120),
      content: clean(params.get("utm_content"), 120)
    };
  }

  forms.forEach(function (form) {
    var status = form.querySelector("[data-lb-contact-status]");
    var submit = form.querySelector("button[type=submit]");
    var startedAt = Date.now() - 3000;

    form.addEventListener("focusin", function () {
      if (form.dataset.started === "1") return;
      form.dataset.started = "1";
      startedAt = Math.min(startedAt, Date.now() - 3000);
      if(window.lbInsightsRecord) window.lbInsightsRecord("Form Start", {category:"Commercial intent",action:"contact-form-start",destination:location.pathname,label:"Contact form started",region:"section"});
    }, { once: true });

    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      var data = new FormData(form);
      var problem = cleanMultiline(data.get("problem"), 1300);
      if (data.get("consequence") !== null && data.get("consequence") !== "") problem = "What is broken in GTM right now: " + problem + "\n\nWhat happens if it is still broken 90 days from now: " + cleanMultiline(data.get("consequence"), 600);
      var payload = {
        v: 1,
        name: clean(data.get("name"), 100),
        email: clean(data.get("email"), 180),
        company: clean(data.get("company"), 140),
        intent: clean(data.get("intent"), 60),
        problem: cleanMultiline(problem, 2000),
        website: clean(data.get("website"), 120),
        startedAt: startedAt,
        conversation_id: window.lbConversation ? window.lbConversation.ensure() : "",
        page: location.pathname,
        referrer: safeReferrerHost(),
        campaign: campaign()
      };

      form.setAttribute("aria-busy", "true");
      submit.disabled = true;
      status.className = "lb-contact-form__status";
      status.textContent = "Sending privately…";

      try {
        var response = await fetch(endpoint, {
          method: "POST",
          mode: "cors",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload)
        });
        if (!response.ok) throw new Error("send_failed");
        var result = await response.json();
        if (result.accepted !== true) throw new Error("not_accepted");
        form.reset();
        startedAt = Date.now();
        status.classList.add("is-success");
        status.textContent = "Saved to Leon's private intake table. Thank you for writing.";
        if (window.lbInsightsRecord) {
          window.lbInsightsRecord("Conversion", {
            category: "Commercial intent",
            action: "contact-form-submit",
            destination: location.pathname,
            label: "Contact form submitted",
            region: "section"
          });
          if (payload.intent.toLowerCase() === "senior operating role") window.lbInsightsRecord("Hiring Funnel Step", {
            step: "email",
            destination: location.pathname,
            label: "Contact form submitted"
          });
        }
      } catch (_) {
        if(window.lbInsightsRecord) window.lbInsightsRecord("Form Failure", {category:"Commercial intent",action:"contact-form-failed",destination:location.pathname,label:"Contact form failed",region:"section"});
        var subject = "[lb-site] " + payload.intent + " from " + payload.name;
        var body = [
          "Name: " + payload.name,
          "Email: " + payload.email,
          "Company: " + payload.company,
          "Intent: " + payload.intent,
          "Page: " + payload.page,
          "",
          "What is broken or changing:",
          payload.problem
        ].join("\n");
        var mailto = "mailto:lbasin23@gmail.com" +
          "?subject=" + encodeURIComponent(subject) +
          "&body=" + encodeURIComponent(body);
        status.classList.add("is-error");
        status.textContent = "";
        var lead = document.createElement("span");
        lead.textContent = "Direct route: ";
        var link = document.createElement("a");
        link.href = mailto;
        link.textContent = "open your email app with everything prefilled";
        var tail = document.createElement("span");
        tail.textContent = " or write to lbasin23@gmail.com";
        status.appendChild(lead);
        status.appendChild(link);
        status.appendChild(tail);
      } finally {
        form.removeAttribute("aria-busy");
        submit.disabled = false;
      }
    });
  });
})();
