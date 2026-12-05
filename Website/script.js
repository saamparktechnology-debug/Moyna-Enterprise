/* =========================================
   MOYNA ENTERPRISE SHARED JAVASCRIPT
========================================= */

/* Replace with your actual WhatsApp number */
const WHATSAPP_NUMBER = "+918509612791";

/* Replace with your actual contact information */
const CONTACT_PHONE = "+918250426003";
const CONTACT_EMAIL = "balaramdas585@gmail.com";

/* =========================================
   PRODUCT CATALOG.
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
   PRODUCT CARD
========================================= */

function productCard(product) {
  const specs = [];

  if (product.color) specs.push("Color: " + product.color);
  if (product.specs) specs.push("Specs: " + product.specs);
  if (product.warranty) specs.push("Warranty: " + product.warranty);

  return `
    <article class="product-card">

      <div class="product-image">
        <span class="product-tag">${product.category.toUpperCase()}</span>
        ${productImage(product)}
      </div>

      <div class="product-content">

        <div class="product-company">${product.company}</div>

        <h3>${product.name}</h3>

        <p class="product-description">${product.description}</p>

        <div class="specs">
          ${specs.map((s) => `<span class="spec">${s}</span>`).join("")}
          <span class="spec">${product.type}</span>
        </div>

        <div class="product-buttons">
          <button class="btn btn-primary btn-small" data-book="${product.id}">
            Enquire on WhatsApp ↗
          </button>
        </div>

        <button class="details-btn" data-detail="${product.id}">
          View details ↓
        </button>

      </div>
    </article>
  `;
}

/* =========================================
   EVENT BINDING FOR PRODUCT CARDS
========================================= */

function bindProductCards(container) {
  container.querySelectorAll("[data-book]").forEach((button) => {
    button.addEventListener("click", () => {
      const product = products.find(
        (p) => p.id === Number(button.dataset.book),
      );
      if (product) bookProduct(product);
    });
  });

  container.querySelectorAll("[data-detail]").forEach((button) => {
    button.addEventListener("click", () => {
      const product = products.find(
        (p) => p.id === Number(button.dataset.detail),
      );
      if (product) openProductModal(product);
    });
  });
}

/* =========================================
   BEST SELLING PRODUCT
========================================= */

function renderBestSelling() {
  const container = document.getElementById("bestSellingProducts");
  if (!container) return;

  const bestSelling = products.filter((p) => [1, 3, 10].includes(p.id));

  container.innerHTML = bestSelling.map(productCard).join("");
  bindProductCards(container);
}

/* =========================================
   FEATURED PRODUCT
========================================= */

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

let activeCategory = "all";

function renderProducts() {
  if (!productContainer) return;

  const query = productSearch.value.trim().toLowerCase();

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
  productEmpty.style.display = filtered.length ? "none" : "block";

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

  if (product.color) specs.push("Color: " + product.color);
  if (product.specs) specs.push("Specifications: " + product.specs);
  if (product.warranty) specs.push("Warranty: " + product.warranty);
  if (product.type) specs.push("Type: " + product.type);

  document.getElementById("modalSpecs").innerHTML = specs
    .map((s) => `<div class="modal-spec">${s}</div>`)
    .join("");

  const button = document.getElementById("modalBook");

  button.onclick = () => bookProduct(product);

  modal.classList.add("open");
  document.body.classList.add("modal-open");
}

function closeProductModal() {
  if (!modal) return;

  modal.classList.remove("open");
  document.body.classList.remove("modal-open");
}

if (modal) {
  document
    .getElementById("modalClose")
    .addEventListener("click", closeProductModal);

  modal.addEventListener("click", (event) => {
    if (event.target === modal) closeProductModal();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeProductModal();
  });
}

/* =========================================
   CATEGORY LINKS ON HOME
========================================= */

document.querySelectorAll("[data-category-link]").forEach((link) => {
  link.addEventListener("click", () => {
    const category = link.dataset.categoryLink;
    window.location.href =
      "products.html?category=" + encodeURIComponent(category);
  });
});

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
   NAVIGATION
========================================= */

const menuBtn = document.getElementById("menuBtn");
const navLinks = document.getElementById("navLinks");

if (menuBtn && navLinks) {
  menuBtn.addEventListener("click", () => {
    navLinks.classList.toggle("open");
  });

  navLinks.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => navLinks.classList.remove("open"));
  });
}

/* =========================================
   THEME
========================================= */

/*const themeBtn = document.getElementById("themeBtn");

function setTheme(isLight) {
  document.body.classList.toggle("light",isLight);
  if(themeBtn) themeBtn.textContent = isLight ? "☾" : "☀";
}

if(themeBtn) {
  themeBtn.addEventListener("click",() => {
    setTheme(!document.body.classList.contains("light"));
  });
}*/

document.body.classList.add("light");

/* =========================================
   LOGO
========================================= */

const logoContainer = document.getElementById("brand");

if (logoContainer) {
  const logo = logoContainer.querySelector(".brand-logo");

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
   CONTACT DETAILS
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

/* =========================================
   FOOTER
========================================= */

const year = document.getElementById("year");

if (year) year.textContent = new Date().getFullYear();

/* =========================================
   PAGE INITIALIZATION
========================================= */
renderBestSelling();
renderFeatured();
renderProducts();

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
        btn.classList.toggle(
          "active",
          btn.dataset.filter === requestedCategory,
        );
      });
    }

    renderProducts();
  }
}
/*For off inspect option */
// (() => {
//     "use strict";

//     // Disable right-click context menu
//     document.addEventListener("contextmenu", (event) => {
//         event.preventDefault();
//     });

//     // Block common inspection and source-view shortcuts
//     document.addEventListener("keydown", (event) => {
//         const key = event.key.toLowerCase();

//         const blocked =
//             key === "f12" ||
//             (event.ctrlKey && event.shiftKey && ["i", "j", "c"].includes(key)) ||
//             (event.ctrlKey && ["u", "s"].includes(key)) ||
//             (event.metaKey && event.altKey && ["i", "j", "c"].includes(key));

//         if (blocked) {
//             event.preventDefault();
//             event.stopPropagation();
//             return false;
//         }
//     }, true);

// })();
