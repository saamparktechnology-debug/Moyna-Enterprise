/* =========================================
   MOYNA ENTERPRISE SHARED JAVASCRIPT
   Preserves all original catalog data & WhatsApp logic
   Enhanced with kinetic animations & studio stage
========================================= */

/* Replace with your actual WhatsApp number */
const WHATSAPP_NUMBER = "+918509612791";

/* Replace with your actual contact information */
const CONTACT_PHONE = "+918250426003";
const CONTACT_EMAIL = "balaramdas585@gmail.com";

/* =========================================
   PRODUCT CATALOG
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

  /* SPARE PARTS — SAMPLE PRODUCTS */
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

  /* RAW MATERIALS — SAMPLE PRODUCTS */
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
   PRODUCT CARD (BOOTSTRAP + DARK LUXURY)
========================================= */

function productCard(product) {
  const specs = [];
  if (product.color) specs.push("Color: " + product.color);
  if (product.specs) specs.push("Specs: " + product.specs);
  if (product.warranty) specs.push("Warranty: " + product.warranty);

  return `
    <div class="col-md-6 col-lg-4 d-flex">
      <article class="glass-card spotlight-card tilt-card w-100 d-flex flex-column justify-content-between">
        <div>
          <div class="product-img-wrap">
            <span class="product-tag">${product.category.toUpperCase()}</span>
            ${productImage(product)}
          </div>

          <div class="p-4">
            <div class="text-uppercase fw-bold mb-1" style="font-size:11px; letter-spacing:0.14em; color:#059669;">
              ${product.company}
            </div>

            <h3 class="h5 fw-bold text-dark mb-2">${product.name}</h3>

            <p class="small mb-3" style="color:#475569; line-height:1.6;">
              ${product.description}
            </p>

            <div class="d-flex flex-wrap gap-1 mb-2">
              ${specs.map((s) => `<span class="spec-pill">${s}</span>`).join("")}
              <span class="spec-pill">${product.type}</span>
            </div>
          </div>
        </div>

        <div class="px-4 pb-4 pt-2 d-flex align-items-center gap-2 border-top" style="border-color:rgba(15,23,42,0.07) !important;">
          <button type="button" class="btn-volt btn-volt-sm flex-grow-1" data-book="${product.id}">
            <i class="bi bi-whatsapp"></i> Enquire ↗
          </button>
          <button type="button" class="btn-glass btn-volt-sm" data-detail="${product.id}">
            Details
          </button>
        </div>
      </article>
    </div>
  `;
}

/* =========================================
   EVENT BINDING FOR PRODUCT CARDS
========================================= */

function bindProductCards(container) {
  container.querySelectorAll("[data-book]").forEach((button) => {
    button.addEventListener("click", () => {
      const product = products.find((p) => p.id === Number(button.dataset.book));
      if (product) bookProduct(product);
    });
  });

  container.querySelectorAll("[data-detail]").forEach((button) => {
    button.addEventListener("click", () => {
      const product = products.find((p) => p.id === Number(button.dataset.detail));
      if (product) openProductModal(product);
    });
  });

  attachInteractiveCards();
}

/* =========================================
   INTERACTIVE HERO SHOWROOM STAGE (INDEX)
========================================= */

const heroSpotlightIds = [1, 3, 2, 13];
let activeHeroProductId = 1;

function initHeroStage() {
  const switcher = document.getElementById("heroSwitcher");
  if (!switcher) return;

  const items = heroSpotlightIds
    .map((id) => products.find((p) => p.id === id))
    .filter(Boolean);

  function renderHeroButtons() {
    switcher.innerHTML = items
      .map(
        (item) => `
      <button type="button" class="switcher-pill ${item.id === activeHeroProductId ? "active" : ""}" data-hero-id="${item.id}">
        ${item.name.split(" ").slice(0, 2).join(" ")}
      </button>
    `
      )
      .join("");

    switcher.querySelectorAll("[data-hero-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextId = Number(btn.dataset.heroId);
        if (nextId === activeHeroProductId) return;
        activeHeroProductId = nextId;
        updateHeroStage();
        renderHeroButtons();
      });
    });
  }

  function updateHeroStage() {
    const item = products.find((p) => p.id === activeHeroProductId) || items[0];
    const img = document.getElementById("heroStageImg");
    const tag = document.getElementById("heroStageTag");
    const title = document.getElementById("heroStageTitle");
    const sub = document.getElementById("heroStageSub");
    const meta1 = document.getElementById("heroStageMeta1");
    const meta2 = document.getElementById("heroStageMeta2");
    const enquireBtn = document.getElementById("heroStageEnquire");

    if (!img) return;
    img.classList.add("fading");
    setTimeout(() => {
      img.src = item.image;
      img.alt = item.name;
      if (tag) tag.textContent = `${item.company.toUpperCase()} • ${item.type.toUpperCase()}`;
      if (title) title.textContent = item.name;
      if (sub) sub.textContent = item.description;
      if (meta1) meta1.textContent = item.color || item.specs || item.category.toUpperCase();
      if (meta2) meta2.textContent = item.warranty || item.type;
      if (enquireBtn) {
        enquireBtn.onclick = () => bookProduct(item);
      }
      img.classList.remove("fading");
    }, 200);
  }

  renderHeroButtons();
  updateHeroStage();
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
  if (productEmpty) {
    productEmpty.style.display = filtered.length ? "none" : "block";
  }
  if (productCount) {
    productCount.textContent = `Showing ${filtered.length} of ${products.length} products`;
  }

  bindProductCards(productContainer);
}

if (productSearch) {
  productSearch.addEventListener("input", renderProducts);
}

const filterContainer = document.getElementById("productFilters");

if (filterContainer) {
  filterContainer.addEventListener("click", (event) => {
    const button = event.target.closest("[data-filter]");
    if (!button) return;

    activeCategory = button.dataset.filter;

    filterContainer
      .querySelectorAll(".filter-btn")
      .forEach((btn) => btn.classList.remove("active"));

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

  const button = document.getElementById("modalBook");
  button.onclick = () => bookProduct(product);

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

  modal.addEventListener("click", (event) => {
    if (event.target === modal) closeProductModal();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeProductModal();
  });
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
   LOGO DETECTION
========================================= */

const logoContainer = document.getElementById("brand");

if (logoContainer) {
  const logo = logoContainer.querySelector(".brand-logo-img");
  if (logo) {
    logo.addEventListener("load", () => {
      if (logo.naturalWidth > 0) logoContainer.classList.add("has-logo");
    });
    logo.addEventListener("error", () => {
      logoContainer.classList.remove("has-logo");
    });
    if (logo.complete && logo.naturalWidth > 0) {
      logoContainer.classList.add("has-logo");
    }
  }
}

/* =========================================
   SPOTLIGHT & 3D TILT MICRO-INTERACTIONS
========================================= */

function attachInteractiveCards() {
  document.querySelectorAll(".spotlight-card").forEach((card) => {
    if (card.dataset.boundInteractive) return;
    card.dataset.boundInteractive = "1";

    card.addEventListener("mousemove", (e) => {
      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      card.style.setProperty("--mx", `${x}px`);
      card.style.setProperty("--my", `${y}px`);

      if (card.classList.contains("tilt-card") && window.innerWidth >= 992) {
        const rx = (y / rect.height - 0.5) * -5;
        const ry = (x / rect.width - 0.5) * 5;
        card.style.transform = `perspective(1000px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-3px)`;
      }
    });

    card.addEventListener("mouseleave", () => {
      if (card.classList.contains("tilt-card")) {
        card.style.transform = "";
      }
    });
  });
}

/* =========================================
   SCROLL REVEALS & HEADER ELEVATION
========================================= */

const revealObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
      }
    });
  },
  { threshold: 0.08 }
);

function initScrollEffects() {
  document.querySelectorAll(".reveal").forEach((el) => revealObserver.observe(el));

  const header = document.querySelector(".site-header");
  if (header) {
    window.addEventListener(
      "scroll",
      () => {
        header.classList.toggle("scrolled", window.scrollY > 24);
      },
      { passive: true }
    );
  }
}

/* =========================================
   CONTACT DETAILS & FOOTER YEAR
========================================= */

document.querySelectorAll("[data-phone]").forEach((el) => {
  el.textContent = CONTACT_PHONE;
});

document.querySelectorAll("[data-email]").forEach((el) => {
  el.textContent = CONTACT_EMAIL;
  el.href = "mailto:" + CONTACT_EMAIL;
});

document.querySelectorAll("[data-whatsapp]").forEach((el) => {
  el.href = whatsappLink("Hello Moyna Enterprise! I would like to enquire.");
});

const year = document.getElementById("year");
if (year) year.textContent = new Date().getFullYear();

/* =========================================
   PAGE INITIALIZATION
========================================= */

initHeroStage();
renderBestSelling();
renderFeatured();
renderProducts();
attachInteractiveCards();
initScrollEffects();

/* =========================================
   PRODUCTS URL CATEGORY
========================================= */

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

/* =========================================
   HOME EV SAVINGS ESTIMATOR (INTERACTIVE)
========================================= */

function initSavingsEstimator() {
  const kmSlider = document.getElementById("estKmSlider");
  const daysSlider = document.getElementById("estDaysSlider");
  if (!kmSlider || !daysSlider) return;

  function updateEstimator() {
    const dailyKm = Number(kmSlider.value);
    const days = Number(daysSlider.value);
    const monthlyKm = dailyKm * days;

    // Indicative per-km comparison (₹0.40/km EV vs ₹3.00/km fuel auto)
    const evMonthly = Math.round(monthlyKm * 0.4);
    const fuelMonthly = Math.round(monthlyKm * 3.0);
    const monthlySavings = Math.max(0, fuelMonthly - evMonthly);
    const yearlySavings = monthlySavings * 12;

    const kmLabel = document.getElementById("estKmVal");
    const daysLabel = document.getElementById("estDaysVal");
    const evOut = document.getElementById("estEvMonthly");
    const fuelOut = document.getElementById("estFuelMonthly");
    const saveMoOut = document.getElementById("estMonthlySave");
    const saveYrOut = document.getElementById("estYearlySave");
    const evBar = document.getElementById("estEvBar");

    if (kmLabel) kmLabel.textContent = `${dailyKm} km / day`;
    if (daysLabel) daysLabel.textContent = `${days} days / month`;
    if (evOut) evOut.textContent = `₹${evMonthly.toLocaleString("en-IN")} / mo`;
    if (fuelOut) fuelOut.textContent = `₹${fuelMonthly.toLocaleString("en-IN")} / mo`;
    if (saveMoOut) saveMoOut.textContent = `₹${monthlySavings.toLocaleString("en-IN")}`;
    if (saveYrOut) saveYrOut.textContent = `₹${yearlySavings.toLocaleString("en-IN")}`;
    if (evBar) {
      const pct = Math.max(10, Math.round((evMonthly / fuelMonthly) * 100));
      evBar.style.width = `${pct}%`;
    }
  }

  kmSlider.addEventListener("input", updateEstimator);
  daysSlider.addEventListener("input", updateEstimator);
  updateEstimator();
}

initSavingsEstimator();
