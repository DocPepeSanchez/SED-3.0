/* ============================================================
   Dr. Henry Dentista — Interacciones
   ============================================================ */
(function () {
  "use strict";

  /* ---- CONFIGURACIÓN (edita aquí tus datos) ---- */
  const CONFIG = {
    // Número de WhatsApp en formato internacional, sin "+" ni espacios.
    whatsapp: "529990000000",
    saludo: "¡Hola! Quiero agendar una valoración dental.",
  };

  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];

  /* ============ WhatsApp deep link ============ */
  function waLink(mensaje) {
    const texto = encodeURIComponent(mensaje || CONFIG.saludo);
    return `https://wa.me/${CONFIG.whatsapp}?text=${texto}`;
  }
  $$("[data-whatsapp]").forEach((el) => {
    el.setAttribute("href", waLink());
    el.setAttribute("target", "_blank");
    el.setAttribute("rel", "noopener");
  });

  /* ============ Año en footer ============ */
  const yearEl = $("#year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* ============ Navbar: scroll + menú móvil ============ */
  const nav = $("#nav");
  const burger = $("#burger");
  const navMobile = $("#navMobile");

  const onScroll = () => {
    nav.classList.toggle("scrolled", window.scrollY > 20);
    $("#toTop").classList.toggle("show", window.scrollY > 600);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  burger.addEventListener("click", () => {
    const open = navMobile.classList.toggle("open");
    burger.setAttribute("aria-expanded", open ? "true" : "false");
  });
  $$("#navMobile a").forEach((a) =>
    a.addEventListener("click", () => {
      navMobile.classList.remove("open");
      burger.setAttribute("aria-expanded", "false");
    })
  );

  $("#toTop").addEventListener("click", () =>
    window.scrollTo({ top: 0, behavior: "smooth" })
  );

  /* ============ Anuncio superior (cerrar) ============ */
  const announce = $("#announce");
  if (localStorage.getItem("dh_announce") === "off") announce.hidden = true;
  $("[data-close-announce]").addEventListener("click", () => {
    announce.hidden = true;
    localStorage.setItem("dh_announce", "off");
  });

  /* ============ Reveal on scroll ============ */
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("in");
          io.unobserve(e.target);
        }
      });
    },
    { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
  );
  $$(".reveal").forEach((el, i) => {
    el.style.transitionDelay = `${(i % 4) * 70}ms`;
    io.observe(el);
  });

  /* ============ Antes / Después ============ */
  const range = $("#baRange");
  if (range) {
    const before = $("#baBefore");
    const handle = $("#baHandle");
    const update = (v) => {
      before.style.clipPath = `inset(0 ${100 - v}% 0 0)`;
      handle.style.left = `${v}%`;
    };
    range.addEventListener("input", (e) => update(e.target.value));
    update(range.value);
  }

  /* ============ Toast ============ */
  const toast = $("#toast");
  let toastT;
  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toastT);
    toastT = setTimeout(() => toast.classList.remove("show"), 4200);
  }

  /* ============ Formulario de cita ============ */
  const form = $("#bookingForm");

  function markField(field, ok) {
    field.classList.toggle("invalid", !ok);
    return ok;
  }

  function validate() {
    let ok = true;
    const nombre = form.nombre;
    const tel = form.telefono;
    const email = form.email;
    const servicio = form.servicio;
    const acepto = form.acepto;

    ok = markField(nombre.closest(".field"), nombre.value.trim().length >= 2) && ok;

    const digits = tel.value.replace(/\D/g, "");
    ok = markField(tel.closest(".field"), digits.length >= 10) && ok;

    // email opcional pero válido si se llena
    const emailOk = email.value.trim() === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value);
    ok = markField(email.closest(".field"), emailOk) && ok;

    ok = markField(servicio.closest(".field"), servicio.value !== "") && ok;

    const acOk = acepto.checked;
    acepto.closest(".check").classList.toggle("invalid", !acOk);
    ok = acOk && ok;

    return ok;
  }

  if (form) {
    // Limpia error al escribir
    $$(".field input, .field select, .field textarea", form).forEach((el) =>
      el.addEventListener("input", () => el.closest(".field").classList.remove("invalid"))
    );
    form.acepto.addEventListener("change", () =>
      form.acepto.closest(".check").classList.remove("invalid")
    );

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!validate()) {
        showToast("Revisa los campos marcados, por favor.");
        return;
      }

      const d = new FormData(form);
      const fecha = d.get("fecha")
        ? new Date(d.get("fecha") + "T00:00:00").toLocaleDateString("es-MX", {
            weekday: "long",
            day: "numeric",
            month: "long",
          })
        : "Lo antes posible";

      const msg =
        `¡Hola! Quiero agendar una valoración dental.\n\n` +
        `👤 Nombre: ${d.get("nombre")}\n` +
        `📱 Teléfono: ${d.get("telefono")}\n` +
        (d.get("email") ? `✉️ Correo: ${d.get("email")}\n` : "") +
        `🦷 Tratamiento: ${d.get("servicio")}\n` +
        `📅 Día preferido: ${fecha}\n` +
        (d.get("horario") ? `🕐 Horario: ${d.get("horario")}\n` : "") +
        (d.get("mensaje") ? `📝 Nota: ${d.get("mensaje")}\n` : "");

      showToast("¡Listo! Abriendo WhatsApp con tu solicitud…");
      setTimeout(() => window.open(waLink(msg), "_blank", "noopener"), 700);
      form.reset();
    });

    // Evita fechas pasadas en el selector
    const dateInput = form.fecha;
    if (dateInput) {
      const t = new Date();
      dateInput.min = t.toISOString().split("T")[0];
    }
  }

  /* ============ Modales (cookies + privacidad) ============ */
  function openModal(id) {
    const m = $(id);
    if (m) {
      m.hidden = false;
      document.body.style.overflow = "hidden";
    }
  }
  function closeModals() {
    $$(".modal").forEach((m) => (m.hidden = true));
    document.body.style.overflow = "";
  }
  $$("[data-close-modal]").forEach((el) => el.addEventListener("click", closeModals));
  $$("[data-open-privacy]").forEach((el) =>
    el.addEventListener("click", (e) => {
      e.preventDefault();
      openModal("#privacyModal");
    })
  );
  document.addEventListener("keydown", (e) => e.key === "Escape" && closeModals());

  /* ============ Consentimiento de cookies ============ */
  const cookies = $("#cookies");
  const cookiesModal = $("#cookiesModal");

  if (!localStorage.getItem("dh_cookies")) {
    setTimeout(() => (cookies.hidden = false), 1200);
  }

  function saveCookies(pref) {
    localStorage.setItem("dh_cookies", JSON.stringify({ ...pref, ts: Date.now() }));
    cookies.hidden = true;
    closeModals();
    showToast("Preferencias de cookies guardadas.");
  }

  $$("[data-open-cookies]").forEach((el) =>
    el.addEventListener("click", (e) => {
      e.preventDefault();
      openModal("#cookiesModal");
    })
  );

  $$("[data-cookies]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const action = btn.dataset.cookies;
      if (action === "accept") saveCookies({ func: true, analytics: true, ads: true });
      else if (action === "reject") saveCookies({ func: false, analytics: false, ads: false });
      else if (action === "save") {
        saveCookies({
          func: $('[data-ck="func"]').checked,
          analytics: $('[data-ck="analytics"]').checked,
          ads: $('[data-ck="ads"]').checked,
        });
      }
    })
  );
})();
