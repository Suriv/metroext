/**
 * @author   iSuriv
 *
 * - dateJson
 * - LoadData
 * - Format
 * - Search
 */

$(document).ready(function () {
  // Helpers
  function getIconClass(connection) {
    var key = connection.trim().toUpperCase();
    if (key === 'ML') {
      return 'icon-line-ml';
    }
    if (key === 'RAMAL' || key === 'LR') {
      return 'icon-line-lr';
    }
    if (key.startsWith('L')) {
      var numStr = key.substring(1);
      var num = parseInt(numStr, 10);
      if (!isNaN(num)) {
        var padded = num < 10 ? '0' + num : '' + num;
        return 'icon-line-' + padded;
      }
    }
    return 'icon-line-' + key.toLowerCase();
  }

  function getLineTitle(lineKey) {
    if (lineKey === 'LR') {
      return 'Línea Ramal';
    }
    if (lineKey === 'ML') {
      return 'Metro Ligero';
    }
    if (lineKey.startsWith('L')) {
      var numStr = lineKey.substring(1);
      var num = parseInt(numStr, 10);
      if (!isNaN(num)) {
        return 'Línea ' + num;
      }
    }
    return lineKey;
  }

  function renderLineCard(sections, lineKey) {
    var $lineCard = $('.line-card');
    $lineCard.empty();

    if (!sections) return;

    sections.forEach(function (section) {
      var $li = $('<li class="line-card--item"></li>');
      $li.append($('<h2 class="line-card__header"></h2>').text(section.seccion));

      section.contactos.forEach(function (contacto) {
        var $p = $('<p class="line-card__info"></p>');
        var showName = true;
        var nameLower = contacto.nombre ? contacto.nombre.trim().toLowerCase() : '';
        var lineKeyLower = lineKey.toLowerCase();

        // Omit names that are redundant (e.g. equal to lineKey or containing "linea" / "línea")
        if (!contacto.nombre ||
          nameLower === lineKeyLower ||
          nameLower.indexOf('linea') === 0 ||
          nameLower.indexOf('línea') === 0 ||
          nameLower.indexOf('ramal') !== -1) {
          showName = false;
        }

        if (showName) {
          $p.append($('<span class="line-card__info--name"></span>').text(contacto.nombre + ': '));
        }
        $p.append($('<span class="line-card__info--tel"></span>').text(contacto.telefono));
        $li.append($p);
      });

      $lineCard.append($li);
    });
  }

  function renderStationsList(stations) {
    var $container = $('.stations__container');
    $container.empty();

    if (!stations) return;

    stations.forEach(function (estacion) {
      var hasConnections = estacion.conexiones && estacion.conexiones.length > 0;
      var $li = $('<li class="stations__item"></li>');
      if (hasConnections) {
        $li.addClass('connect');
      }

      var $details = $('<details class="station-card"></details>');
      var $summary = $('<summary class="station-card__header"></summary>');
      $summary.append($('<h3 class="station-card__header--title"></h3>').text(estacion.nombre));

      if (hasConnections) {
        var $connectSpan = $('<span class="station-card__header--connect"></span>');
        estacion.conexiones.forEach(function (conn) {
          $connectSpan.append($('<span></span>').addClass(getIconClass(conn)));
        });
        $summary.append($connectSpan);
      }

      var $content = $('<div class="station-card__content"></div>');
      $content.append($('<p class="station-card__content--item"></p>').text(estacion.codigo));

      $details.append($summary).append($content);
      $li.append($details);
      $container.append($li);
    });
  }

  function loadLineData() {
    var hash = window.location.hash || '#l1';
    var lineKey = hash.substring(1).toUpperCase(); // 'L1', 'L2', etc.

    // 1. Update the article class (e.g. lines-stations l1)
    var $article = $('article.lines-stations');
    $article.attr('class', 'lines-stations ' + lineKey.toLowerCase());

    // 2. Update the header icon and title
    var $headerSpan = $('.lines-stations__header--line span');
    $headerSpan.attr('class', getIconClass(lineKey));

    var lineTitle = getLineTitle(lineKey);
    $('.lines-stations__header--line h1').text(lineTitle);

    // 3. Fetch data dynamically
    $.when(
      $.getJSON('assets/json/bd_lineas.json'),
      $.getJSON('assets/json/bd_estaciones.json')
    ).done(function (resLineas, resEstaciones) {
      var bdLineas = resLineas[0];
      var bdEstaciones = resEstaciones[0];

      renderLineCard(bdLineas[lineKey], lineKey);
      renderStationsList(bdEstaciones[lineKey]);
    }).fail(function (err) {
      console.error("Error loading JSON files", err);
    });
  }

  var MIN_SEARCH_CHARS = 2;
  var MAX_SEARCH_RESULTS = 8;
  var stationsIndexPromise = null;

  function normalizeText(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function normalizeLineKey(lineKey) {
    var key = String(lineKey || '').trim().toUpperCase();
    return key === 'RAMAL' ? 'LR' : key;
  }

  function buildStationsIndex(bdEstaciones) {
    var stationsMap = new Map();
    var codeCounts = new Map();

    Object.keys(bdEstaciones || {}).forEach(function (lineKey) {
      var lineStations = bdEstaciones[lineKey];
      if (!Array.isArray(lineStations)) return;

      var normalizedParentLine = normalizeLineKey(lineKey);

      lineStations.forEach(function (estacion) {
        var name = String(estacion.nombre || '').trim();
        var code = String(estacion.codigo || '').trim();
        var normalizedName = normalizeText(name);
        var normalizedCode = normalizeText(code);
        var entryKey = normalizedCode + '|' + normalizedName;

        var entry = stationsMap.get(entryKey);
        if (!entry) {
          entry = {
            name: name,
            code: code,
            normalizedName: normalizedName,
            normalizedCode: normalizedCode,
            lines: []
          };
          stationsMap.set(entryKey, entry);
          codeCounts.set(normalizedCode, (codeCounts.get(normalizedCode) || 0) + 1);
        }

        var candidateLines = [normalizedParentLine].concat(estacion.conexiones || []);
        candidateLines.forEach(function (conn) {
          var normalizedConn = normalizeLineKey(conn);
          if (normalizedConn && entry.lines.indexOf(normalizedConn) === -1) {
            entry.lines.push(normalizedConn);
          }
        });
      });
    });

    var stations = [];
    stationsMap.forEach(function (entry) {
      entry.hasDuplicateCode = (codeCounts.get(entry.normalizedCode) || 0) > 1;
      stations.push(entry);
    });

    return stations;
  }

  function fetchStationsIndex() {
    if (!stationsIndexPromise) {
      stationsIndexPromise = fetch('assets/json/bd_estaciones.json')
        .then(function (response) {
          if (!response.ok) {
            throw new Error('HTTP ' + response.status);
          }
          return response.json();
        })
        .then(buildStationsIndex);
    }
    return stationsIndexPromise;
  }

  function filterStations(stations, rawQuery) {
    var query = normalizeText(rawQuery);
    if (query.length < MIN_SEARCH_CHARS) {
      return [];
    }

    var prefixMatches = [];
    var otherMatches = [];

    stations.forEach(function (station) {
      var nameIdx = station.normalizedName.indexOf(query);
      var codeIdx = station.normalizedCode.indexOf(query);
      if (nameIdx === -1 && codeIdx === -1) return;

      if (nameIdx === 0 || codeIdx === 0) {
        prefixMatches.push(station);
      } else {
        otherMatches.push(station);
      }
    });

    return prefixMatches.concat(otherMatches).slice(0, MAX_SEARCH_RESULTS);
  }

  function initStationSearch() {
    var input = document.querySelector('.station-search__box--input');
    var resultsList = document.getElementById('station-search-results');
    if (!input || !resultsList) return;

    var searchBox = input.closest('.station-search__box');
    var currentResults = [];
    var activeIndex = -1;

    function navigateToStation(station) {
      if (!station) return;
      var url = 'stations.html?code=' + encodeURIComponent(station.code);
      if (station.hasDuplicateCode) {
        url += '&name=' + encodeURIComponent(station.name);
      }
      window.location.href = url;
    }

    function closeResults() {
      resultsList.innerHTML = '';
      resultsList.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      input.setAttribute('aria-activedescendant', '');
      currentResults = [];
      activeIndex = -1;
    }

    function setActiveIndex(nextIndex) {
      var items = resultsList.querySelectorAll('.station-search__results--item');
      if (!items.length) {
        activeIndex = -1;
        input.setAttribute('aria-activedescendant', '');
        return;
      }

      if (nextIndex < 0) {
        nextIndex = items.length - 1;
      } else if (nextIndex >= items.length) {
        nextIndex = 0;
      }

      activeIndex = nextIndex;
      items.forEach(function (item, idx) {
        var isActive = idx === activeIndex;
        item.classList.toggle('is-active', isActive);
        item.setAttribute('aria-selected', isActive ? 'true' : 'false');
        if (isActive) {
          input.setAttribute('aria-activedescendant', item.id);
          item.scrollIntoView({ block: 'nearest' });
        }
      });
    }

    function renderResults(matches) {
      resultsList.innerHTML = '';
      currentResults = matches;
      activeIndex = -1;
      input.setAttribute('aria-activedescendant', '');

      if (matches.length === 0) {
        var emptyItem = document.createElement('li');
        emptyItem.className = 'station-search__results--empty';
        emptyItem.setAttribute('role', 'option');
        emptyItem.setAttribute('aria-disabled', 'true');
        emptyItem.textContent = 'No se encontraron estaciones';
        resultsList.appendChild(emptyItem);
        resultsList.hidden = false;
        input.setAttribute('aria-expanded', 'true');
        return;
      }

      matches.forEach(function (station, idx) {
        var li = document.createElement('li');
        li.id = 'station-option-' + idx;
        li.className = 'station-search__results--item';
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', 'false');
        li.setAttribute('data-index', String(idx));

        var nameSpan = document.createElement('span');
        nameSpan.className = 'station-search__results--name';
        nameSpan.textContent = station.name;

        var metaSpan = document.createElement('span');
        metaSpan.className = 'station-search__results--meta';
        metaSpan.textContent = station.code;

        li.appendChild(nameSpan);
        li.appendChild(metaSpan);
        resultsList.appendChild(li);
      });

      resultsList.hidden = false;
      input.setAttribute('aria-expanded', 'true');
    }

    function handleSearchInput() {
      var rawValue = input.value;
      if (normalizeText(rawValue).length < MIN_SEARCH_CHARS) {
        closeResults();
        return;
      }

      fetchStationsIndex()
        .then(function (stations) {
          if (normalizeText(input.value).length < MIN_SEARCH_CHARS) {
            closeResults();
            return;
          }
          renderResults(filterStations(stations, input.value));
        })
        .catch(function (err) {
          console.error('Error loading stations JSON', err);
          closeResults();
        });
    }

    // Preload index so typing feels instant
    fetchStationsIndex().catch(function (err) {
      console.error('Error preloading stations JSON', err);
    });

    input.addEventListener('input', handleSearchInput);

    input.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowDown') {
        if (currentResults.length > 0) {
          event.preventDefault();
          setActiveIndex(activeIndex + 1);
        }
      } else if (event.key === 'ArrowUp') {
        if (currentResults.length > 0) {
          event.preventDefault();
          setActiveIndex(activeIndex - 1);
        }
      } else if (event.key === 'Enter') {
        event.preventDefault();
        if (currentResults.length === 0) {
          return;
        }
        var selected = activeIndex >= 0 ? currentResults[activeIndex] : currentResults[0];
        navigateToStation(selected);
      } else if (event.key === 'Escape') {
        closeResults();
      }
    });

    resultsList.addEventListener('click', function (event) {
      var item = event.target.closest('.station-search__results--item');
      if (!item) return;
      var index = parseInt(item.getAttribute('data-index'), 10);
      if (!isNaN(index) && currentResults[index]) {
        navigateToStation(currentResults[index]);
      }
    });

    document.addEventListener('click', function (event) {
      if (searchBox && !searchBox.contains(event.target)) {
        closeResults();
      }
    });
  }

  function initStationDetail() {
    var container = document.querySelector('.station-search');
    if (!container) return;

    var headerEl = container.querySelector('.station-search__header');
    var nameEl = container.querySelector('.station-search__name');
    var codeEl = container.querySelector('.station-search__code');
    var connectEl = container.querySelector('.station-card__header--connect');
    var emptyEl = container.querySelector('.station-search__empty');
    var emptyMsgEl = container.querySelector('.station-search__empty--message');

    function showEmptyState(message) {
      if (headerEl) headerEl.hidden = true;
      if (emptyMsgEl) emptyMsgEl.textContent = message;
      if (emptyEl) emptyEl.hidden = false;
    }

    var params = new URLSearchParams(window.location.search);
    var codeParam = (params.get('code') || '').trim();
    var nameParam = (params.get('name') || '').trim();

    if (!codeParam) {
      showEmptyState('No se indicó ninguna estación.');
      return;
    }

    fetchStationsIndex()
      .then(function (stations) {
        var normalizedTargetCode = normalizeText(codeParam);
        var normalizedTargetName = normalizeText(nameParam);

        var matches = stations.filter(function (station) {
          return station.normalizedCode === normalizedTargetCode;
        });

        var station = null;
        if (matches.length > 1 && normalizedTargetName) {
          station = matches.find(function (item) {
            return item.normalizedName === normalizedTargetName;
          }) || matches[0];
        } else if (matches.length > 0) {
          station = matches[0];
        }

        if (!station) {
          showEmptyState('No se encontró ninguna estación con el código "' + codeParam + '".');
          return;
        }

        if (emptyEl) emptyEl.hidden = true;
        if (headerEl) headerEl.hidden = false;
        if (nameEl) nameEl.textContent = station.name;
        if (codeEl) codeEl.textContent = station.code;
        if (connectEl) {
          connectEl.innerHTML = '';
          station.lines.forEach(function (lineKey) {
            var lineSpan = document.createElement('span');
            lineSpan.className = getIconClass(lineKey);
            var lineTitle = getLineTitle(lineKey);
            lineSpan.setAttribute('aria-label', lineTitle);
            lineSpan.setAttribute('title', lineTitle);
            connectEl.appendChild(lineSpan);
          });
        }
        document.title = station.name + ' - Metro Extension';
      })
      .catch(function (err) {
        console.error('Error loading station detail', err);
        showEmptyState('Error al cargar los datos de la estación.');
      });
  }

  // Initial load
  if ($('article.lines-stations').length) {
    loadLineData();

    // Load when hash changes
    $(window).on('hashchange', function () {
      loadLineData();
    });
  }

  initStationSearch();
  initStationDetail();
});
