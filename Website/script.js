/* =========================================
   MOYNA ENTERPRISE SHARED JAVASCRIPT
   Visual-First Light Showroom + 360° Turntable + Animated Counters
========================================= */

const WHATSAPP_NUMBER = "+918509612791";
const CONTACT_PHONE = "+918250426003";
const CONTACT_EMAIL = "balaramdas585@gmail.com";

/* =========================================
   PRODUCT CATALOG (100% PRESERVED)
========================================= */

const products = [
  /* VEHICLES */
  {
    id: 1,
    company: "Sodyco",
    name: "Sodyco X Press+ Passenger",
    category: "vehicles",
    type: "Passenger EV",
    color: "Sea Green",
    icon: "🚘",
    image: "assets/vehicles/photo1.jpg",
    description: "Electric passenger vehicle for everyday mobility.",
  },
  {
    id: 2,
    company: "Chirpy",
    name: "Chirpy Loader 1.7",
    category: "vehicles",
    type: "Electric Loader",
    color: "Ocean Blue",
    icon: "🚚",
    image: "assets/vehicles/photo.webp",
    description: "Electric utility loader for commercial transportation.",
  },
  {
    id: 3,
    company: "Bless",
    name: "Bless Passenger (9 Seat)",
    category: "vehicles",
    type: "Passenger EV",
    color: "Ocean Blue & Orange",
    icon: "🚐",
    image: "assets/vehicles/bless-battery.avif",
    description: "Nine-seat electric passenger vehicle.",
  },
  {
    id: 4,
    company: "Sodyco",
    name: "Sodyco Loader 2.2",
    category: "vehicles",
    type: "Electric Loader",
    color: "Deep Green",
    icon: "🚚",
    image: "assets/vehicles/Sodyco.jpg",
    description: "Electric loader for utility and cargo applications.",
  },
  {
    id: 5,
    company: "Kaira",
    name: "Kaira Loader 1.7 Hydraulic",
    category: "vehicles",
    type: "Hydraulic Loader",
    color: "Ocean Blue",
    icon: "🚛",
    image: "assets/vehicles/hydraulic.jpeg",
    description: "Hydraulic electric loader for cargo handling.",
  },
  {
    id: 6,
    company: "Sodyco",
    name: "Sodyco Loader 1.8 Hydraulic",
    category: "vehicles",
    type: "Hydraulic Loader",
    color: "Ocean Blue & Orange",
    icon: "🚛",
    image: "assets/vehicles/Hydraulic.png",
    description: "Hydraulic electric loader designed for utility work.",
  },
  {
    id: 7,
    company: "Apsara",
    name: "Apsara Loader 1.8",
    category: "vehicles",
    type: "Electric Loader",
    color: "Grey & Orange",
    icon: "🚚",
    image: "assets/vehicles/apsara.jpg",
    description: "Electric cargo loader for commercial transportation.",
  },
  {
    id: 8,
    company: "Apsara",
    name: "Apsara Loader 1.91",
    category: "vehicles",
    type: "Electric Loader",
    color: "Grey & Orange",
    icon: "🚚",
    image: "assets/vehicles/apsara1.8.png",
    description: "Utility electric loader for everyday business.",
  },
  {
    id: 9,
    company: "Aahana (E Star)",
    name: "E Star Passenger",
    category: "vehicles",
    type: "Passenger EV",
    color: "Grey & White",
    icon: "🚘",
    image: "assets/vehicles/e-star.webp",
    description: "Electric passenger vehicle for comfortable mobility.",
  },

  /* BATTERIES */
  {
    id: 10,
    company: "TUFF BULL",
    name: "TUFF BULL 145 AH",
    category: "batteries",
    type: "Lead Acid Battery",
    specs: "12V · 145 AH",
    warranty: "15 Months",
    icon: "🔋",
    image: "assets/batteries/tuff-bull-dp-150.webp",
    description: "12V 145 AH battery with 15-month warranty.",
  },
  {
    id: 11,
    company: "TUFF BULL",
    name: "TUFF BULL 140 AH",
    category: "batteries",
    type: "Lead Acid Battery",
    specs: "12V · 140 AH",
    warranty: "12 Months",
    icon: "🔋",
    image: "assets/batteries/ER_1515.webp",
    description: "12V 140 AH battery with 12-month warranty.",
  },
  {
    id: 12,
    company: "Live Gard",
    name: "Live Gard 140 AH",
    category: "batteries",
    type: "Lead Acid Battery",
    specs: "12V · 140 AH",
    warranty: "15 Months",
    icon: "🔋",
    image: "assets/batteries/Inverter_Battery.webp",
    description: "12V 140 AH battery with 15-month warranty.",
  },
  {
    id: 13,
    company: "Akasha",
    name: "Akasha Lithium 105 AH",
    category: "batteries",
    type: "Lithium Battery",
    specs: "60V · 105 AH",
    warranty: "3 Years",
    icon: "🔋",
    image: "assets/batteries/ace-a1.jpg",
    description: "60V 105 AH lithium battery with three-year warranty.",
  },

  /* SPARE PARTS */
  {
    id: 14,
    company: "Moyna Enterprise",
    name: "EV Motor Controller",
    category: "spare",
    type: "Electrical Component",
    specs: "EV Controller",
    icon: "⚙️",
    image: "assets/spare-parts/controllers.webp",
    description:
      "Sample listing for an electric vehicle motor controller. Replace with your actual specifications.",
  },
  {
    id: 15,
    company: "Moyna Enterprise",
    name: "EV DC Converter",
    category: "spare",
    type: "Electrical Component",
    specs: "DC Converter",
    icon: "🔌",
    image: "assets/spare-parts/dc-converter.jpg",
    description:
      "Sample listing for an electric vehicle DC converter. Replace with your actual specifications.",
  },
  {
    id: 16,
    company: "Moyna Enterprise",
    name: "EV Charger",
    category: "spare",
    type: "Charging Component",
    specs: "EV Charger",
    icon: "⚡",
    image: "assets/spare-parts/Charger.png",
    description:
      "Sample listing for an EV charger. Replace with your actual specifications.",
  },
  {
    id: 17,
    company: "Moyna Enterprise",
    name: "EV Brake Components",
    category: "spare",
    type: "Vehicle Component",
    specs: "Brake Assembly",
    icon: "🔧",
    image: "assets/spare-parts/break.jpg",
    description:
      "Sample listing for EV brake components. Replace with your actual inventory.",
  },

  /* RAW MATERIALS */
  {
    id: 18,
    company: "Moyna Enterprise",
    name: "Electrical Copper Wire",
    category: "raw",
    type: "Electrical Raw Material",
    specs: "Copper Wire",
    icon: "🧵",
    image: "",
    description:
      "Sample listing for copper electrical wire. Replace with your actual specifications.",
  },
  {
    id: 19,
    company: "Moyna Enterprise",
    name: "Sheet Metal",
    category: "raw",
    type: "Fabrication Material",
    specs: "Sheet Metal",
    icon: "🔩",
    image: "",
    description:
      "Sample listing for sheet metal material. Replace with your actual inventory.",
  },
  {
    id: 20,
    company: "Moyna Enterprise",
    name: "Industrial Connectors",
    category: "raw",
    type: "Electrical Material",
    specs: "Electrical Connectors",
    icon: "🔌",
    image: "",
    description:
      "Sample listing for industrial connectors. Replace with your actual specifications.",
  },
];

/* =========================================
   WHATSAPP
========================================= */

function whatsappLink(message) {
  return (
    "https://wa.me/" + WHATSAPP_NUMBER + "?text=" + encodeURIComponent(message)
  );
}

function bookProduct(product) {
  const message = [
    "Hello Moyna Enterprise!",
    "I am interested in this product:",
    "",
    "Product: " + product.name,
    "Company: " + product.company,
    "Category: " + product.category,
    product.color ? "Color: " + product.color : null,
    product.specs ? "Specifications: " + product.specs : null,
    product.warranty ? "Warranty: " + product.warranty : null,
    "",
    "Please share the price and availability.",
  ]
    .filter(Boolean)
    .join("\n");

  window.open(whatsappLink(message), "_blank", "noopener,noreferrer");
}

/* =========================================
   IMAGE HANDLING
========================================= */

function productImage(product) {
  if (!product.image) {
    return `<div class="product-placeholder">${product.icon}</div>`;
  }
  return `
    <img
      src="${product.image}"
      alt="${product.name}"
      loading="lazy"
      onerror="this.outerHTML='<div class=\\'product-placeholder\\'>${product.icon}</div>'"
    >
  `;
}

/* =========================================
   VISUAL-FIRST MINIMAL PRODUCT CARD
========================================= */

function productCard(product) {
  const badges = [];
  if (product.specs) badges.push(product.specs);
  else if (product.color) badges.push(product.color);
  if (product.warranty) badges.push(product.warranty);
  else badges.push(product.type);

  return `
    <div class="col-md-6 col-lg-4 d-flex">
      <article class="glass-card spotlight-card tilt-card w-100 d-flex flex-column justify-content-between">
        <div>
          <div class="product-img-wrap" style="cursor:pointer;" data-detail="${product.id}">
            <span class="product-tag">${product.company}</span>
            ${productImage(product)}
          </div>

          <div class="p-3 p-md-4 pb-2">
            <h3 class="h6 fw-bold text-dark mb-2">${product.name}</h3>
            <div class="d-flex flex-wrap gap-1">
              ${badges.map((b) => `<span class="spec-pill">${b}</span>`).join("")}
            </div>
          </div>
        </div>

        <div class="px-3 px-md-4 pb-3 pb-md-4 pt-2 d-flex align-items-center gap-2">
          <button type="button" class="btn-volt btn-volt-sm flex-grow-1" data-book="${product.id}">
            <i class="bi bi-whatsapp"></i> Enquire
          </button>
          <button type="button" class="btn-glass btn-volt-sm" data-detail="${product.id}" aria-label="View details">
            <i class="bi bi-eye"></i>
          </button>
        </div>
      </article>
    </div>
  `;
}

function bindProductCards(container) {
  container.querySelectorAll("[data-book]").forEach((button) => {
    button.addEventListener("click", () => {
      const product = products.find((p) => p.id === Number(button.dataset.book));
      if (product) bookProduct(product);
    });
  });

  container.querySelectorAll("[data-detail]").forEach((el) => {
    el.addEventListener("click", () => {
      const product = products.find((p) => p.id === Number(el.dataset.detail));
      if (product) openProductModal(product);
    });
  });

  attachInteractiveCards();
}

/* =========================================
   INTERACTIVE 360° STUDIO & FLEET GALLERY
========================================= */

const STUDIO_360_FRAMES = [
  {
    angle: "0°",
    label: "Front 3/4",
    img: "assets/studio360/angle_0.jpg",
    hotspots: [
      { x: 35, y: 52, title: "LED DRL Headlamps", detail: "High-visibility dual projector beam" },
      { x: 54, y: 44, title: "Ergonomic Cabin", detail: "Cushioned seating & wide legroom" },
      { x: 31, y: 76, title: "Alloy Wheel & Fork", detail: "Heavy-duty telescopic suspension" }
    ]
  },
  {
    angle: "90°",
    label: "Side Profile",
    img: "assets/studio360/angle_90.jpg",
    hotspots: [
      { x: 52, y: 56, title: "Reinforced Chassis", detail: "Balanced wheelbase for city stability" },
      { x: 46, y: 42, title: "Easy-Entry Cabin", detail: "Wide step-in height for passengers" }
    ]
  },
  {
    angle: "180°",
    label: "Rear 3/4",
    img: "assets/studio360/angle_180.jpg",
    hotspots: [
      { x: 59, y: 58, title: "LED Tail Lamps", detail: "Bright rear visibility & safety reflectors" },
      { x: 67, y: 36, title: "Panoramic Rear Glass", detail: "Clear rear sightline & ventilation" }
    ]
  },
  {
    angle: "270°",
    label: "Front Right",
    img: "assets/studio360/angle_270.jpg",
    hotspots: [
      { x: 64, y: 51, title: "Aerodynamic Windshield", detail: "Wide wiper sweep for monsoon clarity" },
      { x: 45, y: 46, title: "Passenger Comfort", detail: "Supportive backrest & grab rails" }
    ]
  }
];

function initStudio360() {
  const stageWrap = document.getElementById("stage360Wrap");
  const stageImg = document.getElementById("stage360Img");
  const slider = document.getElementById("spinSlider");
  const angleLabel = document.getElementById("angleReadout");
  const anglePills = document.getElementById("anglePills");
  const hotspotLayer = document.getElementById("hotspotLayer");
  const hotspotCard = document.getElementById("hotspotCard");
  const autoBtn = document.getElementById("autoSpinBtn");
  const zoomBtn = document.getElementById("zoom360Btn");
  const mode360Btn = document.getElementById("mode360Btn");
  const modeFleetBtn = document.getElementById("modeFleetBtn");
  const panel360 = document.getElementById("controls360");
  const panelFleet = document.getElementById("controlsFleet");
  const fleetStrip = document.getElementById("fleetThumbStrip");

  if (!stageWrap || !stageImg) return;

  let currentFrame = 0;
  let autoTimer = null;
  let isZoomed = false;
  let mode = "360";
  let dragStartX = null;

  // Preload 360 frames for zero flicker
  STUDIO_360_FRAMES.forEach((f) => {
    const pre = new Image();
    pre.src = f.img;
  });

  function renderFrame(idx) {
    currentFrame = ((idx % STUDIO_360_FRAMES.length) + STUDIO_360_FRAMES.length) % STUDIO_360_FRAMES.length;
    const f = STUDIO_360_FRAMES[currentFrame];
    stageImg.src = f.img;
    stageImg.alt = `E-Rickshaw ${f.label} View`;
    if (slider) slider.value = currentFrame;
    if (angleLabel) angleLabel.textContent = `${f.angle} · ${f.label}`;

    if (anglePills) {
      anglePills.querySelectorAll("[data-angle-idx]").forEach((btn) => {
        btn.classList.toggle("active", Number(btn.dataset.angleIdx) === currentFrame);
      });
    }

    // Render interactive hotspots
    if (hotspotLayer) {
      hotspotLayer.innerHTML = f.hotspots
        .map(
          (h, i) => `
        <button type="button" class="hotspot-pin ${i === 0 ? "active" : ""}" style="left:${h.x}%; top:${h.y}%;" data-hs="${i}" aria-label="${h.title}">+</button>
      `
        )
        .join("");

      const showHotspot = (i) => {
        const hs = f.hotspots[i];
        if (!hs || !hotspotCard) return;
        hotspotCard.classList.remove("d-none");
        hotspotCard.innerHTML = `
          <div class="fw-bold small text-dark">${hs.title}</div>
          <div class="small" style="color:#475569; font-size:12px;">${hs.detail}</div>
        `;
        hotspotLayer.querySelectorAll(".hotspot-pin").forEach((b) => {
          b.classList.toggle("active", Number(b.dataset.hs) === i);
        });
      };

      hotspotLayer.querySelectorAll(".hotspot-pin").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          showHotspot(Number(btn.dataset.hs));
        });
      });

      showHotspot(0);
    }
  }

  function stopAutoSpin() {
    if (autoTimer) {
      clearInterval(autoTimer);
      autoTimer = null;
    }
    if (autoBtn) {
      autoBtn.innerHTML = `<i class="bi bi-arrow-repeat"></i> Auto Spin`;
      autoBtn.classList.remove("active");
    }
  }

  function toggleAutoSpin() {
    if (autoTimer) {
      stopAutoSpin();
    } else {
      autoTimer = setInterval(() => renderFrame(currentFrame + 1), 1100);
      if (autoBtn) {
        autoBtn.innerHTML = `<i class="bi bi-pause-fill"></i> Pause`;
        autoBtn.classList.add("active");
      }
    }
  }

  if (anglePills) {
    anglePills.innerHTML = STUDIO_360_FRAMES.map(
      (f, i) => `<button type="button" class="switcher-pill ${i === 0 ? "active" : ""}" data-angle-idx="${i}">${f.angle} ${f.label}</button>`
    ).join("");
    anglePills.querySelectorAll("[data-angle-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        stopAutoSpin();
        renderFrame(Number(btn.dataset.angleIdx));
      });
    });
  }

  if (slider) {
    slider.addEventListener("input", (e) => {
      stopAutoSpin();
      renderFrame(Number(e.target.value));
    });
  }

  if (autoBtn) autoBtn.addEventListener("click", toggleAutoSpin);

  if (zoomBtn) {
    zoomBtn.addEventListener("click", () => {
      isZoomed = !isZoomed;
      stageImg.classList.toggle("zoomed", isZoomed);
      zoomBtn.innerHTML = isZoomed
        ? `<i class="bi bi-zoom-out"></i> Reset`
        : `<i class="bi bi-zoom-in"></i> Zoom`;
    });
  }

  // Drag / Touch to Spin
  stageWrap.addEventListener("pointerdown", (e) => {
    if (mode !== "360" || e.target.closest(".hotspot-pin")) return;
    dragStartX = e.clientX;
    stopAutoSpin();
  });

  window.addEventListener("pointermove", (e) => {
    if (dragStartX === null || mode !== "360") return;
    const dx = e.clientX - dragStartX;
    if (Math.abs(dx) > 48) {
      renderFrame(currentFrame + (dx > 0 ? 1 : -1));
      dragStartX = e.clientX;
    }
  });

  window.addEventListener("pointerup", () => {
    dragStartX = null;
  });

  // Fleet Gallery Mode (MOYNA ENTERPRISE real vehicles)
  const fleetVehicles = products.filter((p) => p.category === "vehicles");
  if (fleetStrip) {
    fleetStrip.innerHTML = fleetVehicles
      .map(
        (v, idx) => `
      <div class="col-4 col-sm-3 col-md-2">
        <button type="button" class="gallery-thumb w-100 ${idx === 0 ? "active" : ""}" data-fleet-id="${v.id}" title="${v.name}">
          <img src="${v.image}" alt="${v.name}">
        </button>
      </div>
    `
      )
      .join("");

    fleetStrip.querySelectorAll("[data-fleet-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const v = fleetVehicles.find((x) => x.id === Number(btn.dataset.fleetId));
        if (!v) return;
        stageImg.src = v.image;
        stageImg.alt = v.name;
        if (angleLabel) angleLabel.textContent = `${v.company} · ${v.name}`;
        if (hotspotCard) {
          hotspotCard.classList.remove("d-none");
          hotspotCard.innerHTML = `
            <div class="fw-bold small text-dark">${v.name}</div>
            <div class="small mb-2" style="color:#475569; font-size:12px;">${v.type} · ${v.color || ""}</div>
            <button type="button" class="btn-volt btn-volt-sm py-1 px-2" id="fleetStageEnq" style="font-size:11px;">
              <i class="bi bi-whatsapp"></i> Enquire
            </button>
          `;
          document.getElementById("fleetStageEnq").onclick = () => bookProduct(v);
        }
        fleetStrip.querySelectorAll(".gallery-thumb").forEach((t) => t.classList.remove("active"));
        btn.classList.add("active");
      });
    });
  }

  function setMode(next) {
    mode = next;
    stopAutoSpin();
    isZoomed = false;
    stageImg.classList.remove("zoomed");
    if (zoomBtn) zoomBtn.innerHTML = `<i class="bi bi-zoom-in"></i> Zoom`;

    if (mode === "360") {
      if (mode360Btn) mode360Btn.classList.add("active");
      if (modeFleetBtn) modeFleetBtn.classList.remove("active");
      if (panel360) panel360.classList.remove("d-none");
      if (panelFleet) panelFleet.classList.add("d-none");
      if (hotspotLayer) hotspotLayer.classList.remove("d-none");
      renderFrame(currentFrame);
    } else {
      if (modeFleetBtn) modeFleetBtn.classList.add("active");
      if (mode360Btn) mode360Btn.classList.remove("active");
      if (panel360) panel360.classList.add("d-none");
      if (panelFleet) panelFleet.classList.remove("d-none");
      if (hotspotLayer) hotspotLayer.classList.add("d-none");
      const firstBtn = fleetStrip ? fleetStrip.querySelector("[data-fleet-id]") : null;
      if (firstBtn) firstBtn.click();
    }
  }

  if (mode360Btn) mode360Btn.addEventListener("click", () => setMode("360"));
  if (modeFleetBtn) modeFleetBtn.addEventListener("click", () => setMode("fleet"));

  renderFrame(0);
}

/* =========================================
   ANIMATED BUSINESS COUNTERS
========================================= */

function initCounters() {
  const counters = document.querySelectorAll(".counter-num");
  if (!counters.length) return;

  const obs = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting || entry.target.dataset.counted) return;
        entry.target.dataset.counted = "1";
        const target = Number(entry.target.dataset.target || 0);
        const suffix = entry.target.dataset.suffix || "";
        const start = performance.now();
        const dur = 1100;
        function tick(now) {
          const p = Math.min((now - start) / dur, 1);
          const eased = 1 - Math.pow(1 - p, 3);
          entry.target.textContent = Math.round(eased * target) + suffix;
          if (p < 1) requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      });
    },
    { threshold: 0.3 }
  );

  counters.forEach((c) => obs.observe(c));
}

/* =========================================
   BEST SELLING & FEATURED PRODUCTS
========================================= */

function renderBestSelling() {
  const container = document.getElementById("bestSellingProducts");
  if (!container) return;
  const bestSelling = products.filter((p) => [1, 3, 10].includes(p.id));
  container.innerHTML = bestSelling.map(productCard).join("");
  bindProductCards(container);
}

function renderFeatured() {
  const container = document.getElementById("featuredProducts");
  if (!container) return;
  const featured = products.filter((p) => [10, 13, 1, 3, 2, 4].includes(p.id));
  container.innerHTML = featured.map(productCard).join("");
  bindProductCards(container);
}

/* =========================================
   PRODUCT PAGE FILTERING
========================================= */

const productContainer = document.getElementById("allProducts");
const productSearch = document.getElementById("productSearch");
const productEmpty = document.getElementById("productEmpty");
const productCount = document.getElementById("productCount");

let activeCategory = "all";

function renderProducts() {
  if (!productContainer) return;

  const query = productSearch ? productSearch.value.trim().toLowerCase() : "";

  const filtered = products.filter((product) => {
    const categoryMatch =
      activeCategory === "all" || product.category === activeCategory;
    const searchMatch =
      `${product.name} ${product.company} ${product.category} ${product.type} ${product.color || ""} ${product.specs || ""}`
        .toLowerCase()
        .includes(query);
    return categoryMatch && searchMatch;
  });

  productContainer.innerHTML = filtered.map(productCard).join("");
  if (productEmpty) productEmpty.style.display = filtered.length ? "none" : "block";
  if (productCount) productCount.textContent = `${filtered.length} of ${products.length} items`;

  bindProductCards(productContainer);
}

if (productSearch) productSearch.addEventListener("input", renderProducts);

const filterContainer = document.getElementById("productFilters");
if (filterContainer) {
  filterContainer.addEventListener("click", (event) => {
    const button = event.target.closest("[data-filter]");
    if (!button) return;
    activeCategory = button.dataset.filter;
    filterContainer.querySelectorAll(".filter-btn").forEach((btn) => btn.classList.remove("active"));
    button.classList.add("active");
    renderProducts();
  });
}

/* =========================================
   PRODUCT DETAILS MODAL
========================================= */

const modal = document.getElementById("productModal");

function openProductModal(product) {
  if (!modal) return;
  document.getElementById("modalImage").innerHTML = productImage(product);
  document.getElementById("modalCompany").textContent = product.company;
  document.getElementById("modalTitle").textContent = product.name;
  document.getElementById("modalDescription").textContent = product.description;

  const specs = [];
  if (product.color) specs.push({ k: "Color", v: product.color });
  if (product.specs) specs.push({ k: "Specifications", v: product.specs });
  if (product.warranty) specs.push({ k: "Warranty", v: product.warranty });
  if (product.type) specs.push({ k: "Type", v: product.type });

  document.getElementById("modalSpecs").innerHTML = specs
    .map(
      (s) => `
      <div class="col-6">
        <div class="p-3 rounded-3" style="background:#f8fbf9; border:1px solid rgba(15,23,42,0.08);">
          <small class="d-block text-uppercase" style="font-size:10px; letter-spacing:0.12em; color:#475569;">${s.k}</small>
          <strong class="text-dark small">${s.v}</strong>
        </div>
      </div>
    `
    )
    .join("");

  document.getElementById("modalBook").onclick = () => bookProduct(product);
  modal.classList.add("open");
  document.body.classList.add("modal-open-custom");
}

function closeProductModal() {
  if (!modal) return;
  modal.classList.remove("open");
  document.body.classList.remove("modal-open-custom");
}

if (modal) {
  const closeBtn = document.getElementById("modalClose");
  if (closeBtn) closeBtn.addEventListener("click", closeProductModal);
  modal.addEventListener("click", (e) => { if (e.target === modal) closeProductModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeProductModal(); });
}

/* =========================================
   CONTACT FORM WHATSAPP
========================================= */

const enquiryForm = document.getElementById("enquiryForm");
if (enquiryForm) {
  enquiryForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = document.getElementById("formName").value.trim();
    const phone = document.getElementById("formPhone").value.trim();
    const category = document.getElementById("formCategory").value;
    const message = document.getElementById("formMessage").value.trim();

    const text = [
      "Hello Moyna Enterprise!",
      "New website enquiry:",
      "",
      "Name: " + name,
      "Phone: " + phone,
      "Category: " + category,
      "Message: " + message,
    ].join("\n");

    window.open(whatsappLink(text), "_blank", "noopener,noreferrer");
  });
}

/* =========================================
   EV SAVINGS ESTIMATOR
========================================= */

function initSavingsEstimator() {
  const kmSlider = document.getElementById("estKmSlider");
  const daysSlider = document.getElementById("estDaysSlider");
  if (!kmSlider || !daysSlider) return;

  function updateEstimator() {
    const dailyKm = Number(kmSlider.value);
    const days = Number(daysSlider.value);
    const monthlyKm = dailyKm * days;
    const evMonthly = Math.round(monthlyKm * 0.4);
    const fuelMonthly = Math.round(monthlyKm * 3.0);
    const monthlySavings = Math.max(0, fuelMonthly - evMonthly);
    const yearlySavings = monthlySavings * 12;

    const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    set("estKmVal", `${dailyKm} km`);
    set("estDaysVal", `${days} days`);
    set("estEvMonthly", `₹${evMonthly.toLocaleString("en-IN")}/mo`);
    set("estFuelMonthly", `₹${fuelMonthly.toLocaleString("en-IN")}/mo`);
    set("estMonthlySave", `₹${monthlySavings.toLocaleString("en-IN")}`);
    set("estYearlySave", `₹${yearlySavings.toLocaleString("en-IN")}`);
    const evBar = document.getElementById("estEvBar");
    if (evBar) evBar.style.width = `${Math.max(10, Math.round((evMonthly / fuelMonthly) * 100))}%`;
  }

  kmSlider.addEventListener("input", updateEstimator);
  daysSlider.addEventListener("input", updateEstimator);
  updateEstimator();
}

/* =========================================
   LOGO, SPOTLIGHT, REVEALS, CONTACT & INIT
========================================= */

const logoContainer = document.getElementById("brand");
if (logoContainer) {
  const logo = logoContainer.querySelector(".brand-logo-img");
  if (logo) {
    logo.addEventListener("load", () => { if (logo.naturalWidth > 0) logoContainer.classList.add("has-logo"); });
    logo.addEventListener("error", () => logoContainer.classList.remove("has-logo"));
    if (logo.complete && logo.naturalWidth > 0) logoContainer.classList.add("has-logo");
  }
}

function attachInteractiveCards() {
  document.querySelectorAll(".spotlight-card").forEach((card) => {
    if (card.dataset.boundInteractive) return;
    card.dataset.boundInteractive = "1";
    card.addEventListener("mousemove", (e) => {
      const rect = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${e.clientX - rect.left}px`);
      card.style.setProperty("--my", `${e.clientY - rect.top}px`);
      if (card.classList.contains("tilt-card") && window.innerWidth >= 992) {
        const rx = ((e.clientY - rect.top) / rect.height - 0.5) * -5;
        const ry = ((e.clientX - rect.left) / rect.width - 0.5) * 5;
        card.style.transform = `perspective(1000px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-3px)`;
      }
    });
    card.addEventListener("mouseleave", () => {
      if (card.classList.contains("tilt-card")) card.style.transform = "";
    });
  });
}

const revealObserver = new IntersectionObserver(
  (entries) => { entries.forEach((e) => { if (e.isIntersecting) e.target.classList.add("visible"); }); },
  { threshold: 0.08 }
);

document.querySelectorAll(".reveal").forEach((el) => revealObserver.observe(el));

const header = document.querySelector(".site-header");
if (header) {
  window.addEventListener("scroll", () => header.classList.toggle("scrolled", window.scrollY > 24), { passive: true });
}

document.querySelectorAll("[data-phone]").forEach((el) => { el.textContent = CONTACT_PHONE; });
document.querySelectorAll("[data-email]").forEach((el) => { el.textContent = CONTACT_EMAIL; el.href = "mailto:" + CONTACT_EMAIL; });
document.querySelectorAll("[data-whatsapp]").forEach((el) => { el.href = whatsappLink("Hello Moyna Enterprise! I would like to enquire."); });

const year = document.getElementById("year");
if (year) year.textContent = new Date().getFullYear();

initStudio360();
initCounters();
initSavingsEstimator();
renderBestSelling();
renderFeatured();
renderProducts();
attachInteractiveCards();

if (productContainer) {
  const params = new URLSearchParams(window.location.search);
  const requestedCategory = params.get("category");
  const allowed = ["all", "vehicles", "batteries", "spare", "raw"];
  if (requestedCategory && allowed.includes(requestedCategory)) {
    activeCategory = requestedCategory;
    if (filterContainer) {
      filterContainer.querySelectorAll("[data-filter]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.filter === requestedCategory);
      });
    }
    renderProducts();
  }
}
