const MAX_RECENT = 5;

function saveRecent(label, lat, lon) {
  const key = "recentCities";
  let recent = JSON.parse(localStorage.getItem(key)) || [];
  recent = recent.filter((entry) => entry.label !== label);
  recent.unshift({ label, lat, lon });
  if (recent.length > MAX_RECENT) recent.pop();
  localStorage.setItem(key, JSON.stringify(recent));
  renderRecent();
}

function renderRecent() {
  const list = document.getElementById("cityList");
  const recent = JSON.parse(localStorage.getItem("recentCities")) || [];
  list.innerHTML = "";
  recent.forEach(({ label, lat, lon }) => {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.textContent = label;
    btn.onclick = () => getUVData(lat, lon, label);
    li.appendChild(btn);
    list.appendChild(li);
  });
}

async function reverseGeocode(lat, lon) {
  const apiKey = "32e5d625bd184435b127594905cd0f3b";
  const url = `https://api.opencagedata.com/geocode/v1/json?q=${lat}+${lon}&key=${apiKey}`;

  try {
    const res = await fetch(url);
    const data = await res.json();
    const { city, town, village, country } = data.results[0].components;
    const locationName = [city || town || village, country].filter(Boolean).join(", ");
    return locationName || `Lat: ${lat.toFixed(2)}, Lon: ${lon.toFixed(2)}`;
  } catch (error) {
    console.error("Reverse geocoding failed", error);
    return `Lat: ${lat.toFixed(2)}, Lon: ${lon.toFixed(2)}`;
  }
}

async function getUVFromCity() {
  const city = document.getElementById("city").value.trim();
  const resultEl = document.getElementById("result");
  if (!city) {
    resultEl.innerHTML = "Please enter a city name.";
    return;
  }

  resultEl.innerHTML = "Searching...";
  try {
    const geoRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`);
    const geoData = await geoRes.json();
    if (!geoData.results || geoData.results.length === 0) {
      resultEl.innerHTML = "City not found.";
      return;
    }

    const { latitude, longitude, name, country } = geoData.results[0];
    const label = `${name}, ${country}`;
    saveRecent(label, latitude, longitude);
    getUVData(latitude, longitude, label);
  } catch (err) {
    console.error(err);
    resultEl.innerHTML = "Error fetching city coordinates.";
  }
}

function getUVFromLocation() {
  const resultEl = document.getElementById("result");
  resultEl.innerHTML = "Getting your location...";
  if (!navigator.geolocation) {
    resultEl.innerHTML = "Geolocation is not supported by your browser.";
    return;
  }

  navigator.geolocation.getCurrentPosition(
    async (position) => {
      const { latitude, longitude } = position.coords;
      const label = await reverseGeocode(latitude, longitude);
      saveRecent(label, latitude, longitude);
      getUVData(latitude, longitude, label);
    },
    (error) => {
      console.error(error);
      resultEl.innerHTML = "Unable to retrieve your location.";
    }
  );
}

// Skin type burn times (in minutes at UV index 1)
const burnTimes = {
  1: 67,  // Type I
  2: 100, // Type II
  3: 200, // Type III
  4: 300, // Type IV
  5: 400, // Type V
  6: 500  // Type VI
};

function calculateSafeExposure(uv, skinType) {
  if (!burnTimes[skinType] || uv === 0) return "N/A";
  const safeMinutes = Math.floor(burnTimes[skinType] / uv);
  const min = Math.floor(safeMinutes);
  const hr = Math.floor(min / 60);
  const minLeft = min % 60;
  return hr > 0 ? `${hr} hr ${minLeft} min` : `${minLeft} min`;
}

async function getUVData(latitude, longitude, label) {
  const resultEl = document.getElementById("result");
  const skinType = document.getElementById("skinType")?.value || 3;

  try {
    const uvRes = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=uv_index`);
    const uvData = await uvRes.json();
    const uv = uvData.current?.uv_index;

    if (uv === undefined) {
      resultEl.innerHTML = "UV index data not available.";
      return;
    }

    // Determine message and color level
    let level = "", message = "";
    if (uv < 3) {
      level = "🟢 Low";
      message = "Safe to go outside!";
    } else if (uv < 6) {
      level = "🟡 Moderate";
      message = "Wear sunglasses!";
    } else if (uv < 8) {
      level = "🟠 High";
      message = "Wear sunscreen!";
    } else if (uv < 11) {
      level = "🔴 Very High";
      message = "Avoid midday sun!";
    } else {
      level = "🟣 Extreme";
      message = "Stay indoors if possible!";
    }

    const safeTime = calculateSafeExposure(uv, skinType);
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    resultEl.innerHTML = `
      <div style="font-size: 20px; font-weight: bold;">${label}</div>
      <div style="color: gray; font-size: 14px;">${timeStr}<br>Updated just now</div>
      <br>
      <div style="font-size: 22px;">UV Index: <strong>${uv}</strong> <span style="font-size: 16px;">(${level})</span></div>
      <div style="font-size: 16px; margin-bottom: 10px;">${message}</div>
      <div style="font-size: 18px;">☀️ Safe Exposure for Skin Type ${skinType}:</div>
      <div style="font-size: 22px; font-weight: bold;">${safeTime}</div>
    `;
  } catch (err) {
    console.error(err);
    resultEl.innerHTML = "Error fetching UV data.";
  }
}

function clearRecentCities() {
  localStorage.removeItem("recentCities");
  renderRecent();
}

renderRecent();
