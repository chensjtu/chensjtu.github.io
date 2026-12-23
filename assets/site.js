/* Shared behaviour for index.html and index_zh.html. */
(function () {
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var paused = function () { return document.documentElement.classList.contains('motion-paused'); };

  /* Some clips come with their ground taken out, once for a light page and once for a dark one. */
  var cuts = document.querySelectorAll('video[data-day]');
  var dress = function () {
    var day = document.documentElement.dataset.theme === 'light';
    cuts.forEach(function (video) {
      var name = day ? video.dataset.day : video.dataset.night, source = video.querySelector('source');
      var file = 'videos/web/' + name + '.mp4', picture = 'images/web/' + name + '.jpg';
      video.classList.add('cut');
      if (video.dataset.poster) video.dataset.poster = picture;
      if (video.poster) video.poster = picture;
      if (source.getAttribute('src') === file) return;
      var playing = !video.paused;
      source.setAttribute('src', file);
      if (video.readyState || video.networkState) video.load();
      if (playing) { var attempt = video.play(); if (attempt && attempt.catch) attempt.catch(function () {}); }
    });
  };
  dress();
  document.addEventListener('theme:change', dress);

  /* Later pictures load when they are about a screen away. */
  var early = document.querySelectorAll('video[data-poster]');
  var show = function (video) { video.poster = video.dataset.poster; };
  if ('IntersectionObserver' in window) {
    var near = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        near.unobserve(entry.target);
        entry.target._videos.forEach(show);
      });
    }, { rootMargin: '100% 0px' });
    early.forEach(function (video) {
      /* On wide screens the video sits on the stage, so watch the project's text instead. */
      var article = document.getElementById('project-' + video.closest('.work-media').dataset.work);
      article._videos = [video];
      near.observe(article);
    });
  } else {
    early.forEach(show);
  }
  document.querySelectorAll('.profile-photo-frame').forEach(function (frame) {
    /* A mouse shows the drawing while it is over the photo; a tap or a key turns it on and off. */
    var second = frame.querySelector('img[data-src]'), button = frame.querySelector('button'), drawn = false;
    var turn = function () { frame.classList.toggle('is-drawn', drawn); };
    var show = function (on, event) {
      if (frame.dataset.pulled) return; /* the end of a pull is not a tap */
      drawn = on;
      button.setAttribute('aria-pressed', on);
      if (event.clientX || event.clientY) {
        var box = frame.getBoundingClientRect();
        frame.style.setProperty('--x', Math.max(0, Math.min(100, 100 * (event.clientX - box.left) / box.width)) + '%');
        frame.style.setProperty('--y', Math.max(0, Math.min(100, 100 * (event.clientY - box.top) / box.height)) + '%');
      }
      /* assets/portrait.js shows it as a model you can turn. Until that is there, the flat picture does. */
      var spot = function (name) { var at = parseFloat(frame.style.getPropertyValue(name)); return isNaN(at) ? undefined : at / 100; };
      frame.dispatchEvent(new CustomEvent('portrait:show', { detail: { on: on, x: spot('--x'), y: spot('--y') } }));
      if (on && !second.src && !frame.classList.contains('is-solid')) {
        second.src = second.dataset.src;
        second.decode().then(turn, turn);
      } else turn();
    };
    frame.addEventListener('pointerenter', function (event) { if (event.pointerType === 'mouse') show(true, event); });
    frame.addEventListener('pointerleave', function (event) { if (event.pointerType === 'mouse') show(false, event); });
    button.addEventListener('click', function (event) { show(!drawn, event); });
  });

  /* Videos load and play only while they are on screen. */
  var videos = document.querySelectorAll('video[data-autoplay]');
  if (still || !('IntersectionObserver' in window)) {
    videos.forEach(function (video) { video.controls = !video.closest('.tile'); });
  } else {
    var watcher = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var video = entry.target;
        if (video.closest('.stage')) return; /* assets/scene.js plays the project on stage */
        if (video.closest('.tile')) return; /* the highlights take turns, below */
        if (!entry.isIntersecting || paused()) { video.pause(); return; }
        video.muted = true;
        var attempt = video.play();
        if (attempt && attempt.catch) attempt.catch(function () {
          /* A quick scroll past also rejects play(); offer controls only if it stays blocked. */
          if (video.paused && video.error === null && video.readyState >= 2) video.controls = true;
        });
      });
    }, { threshold: 0.25 });
    videos.forEach(function (video) { watcher.observe(video); });

    /* The highlights play one at a time. It is calmer, and browsers drop the whole page
       to 30 frames a second once two clips have run together. */
    var tiles = Array.from(document.querySelectorAll('.tile video'));
    var turn = 0, onScreen = false, held = false;
    var playTurn = function (index) {
      while (!tiles[index].offsetWidth && index !== turn) index = (index + 1) % tiles.length; /* folded away */
      turn = index;
      tiles.forEach(function (video, i) { if (i !== turn) video.pause(); });
      if (!onScreen || paused()) { tiles[turn].pause(); return; }
      tiles[turn].muted = true;
      var attempt = tiles[turn].play();
      if (attempt && attempt.catch) attempt.catch(function () {});
    };
    tiles.forEach(function (video, index) {
      var pass = function () { if (index === turn && !held) playTurn((index + 1) % tiles.length); };
      video.loop = false;
      video.addEventListener('ended', function () { if (held) playTurn(index); else pass(); });
      video.addEventListener('error', pass, true);
      var tile = video.closest('.tile');
      tile.addEventListener('pointerenter', function (event) {
        if (event.pointerType !== 'mouse') return;
        held = true;
        playTurn(index);
      });
      tile.addEventListener('pointerleave', function () { held = false; });
    });
    if (tiles.length) {
      new IntersectionObserver(function (entries) {
        onScreen = entries[entries.length - 1].isIntersecting;
        playTurn(turn);
      }, { threshold: 0.3 }).observe(tiles[0].closest('.tiles'));
    }

    /* One switch rests every clip and the point cloud. */
    document.querySelectorAll('.motion-button').forEach(function (button) {
      button.hidden = false;
      button.addEventListener('click', function () {
        var rest = document.documentElement.classList.toggle('motion-paused');
        button.textContent = rest ? button.dataset.play : button.dataset.pause;
        document.dispatchEvent(new CustomEvent('motion:change'));
        videos.forEach(function (video) { watcher.unobserve(video); watcher.observe(video); });
        if (tiles.length) playTurn(turn);
      });
    });
  }

  /* A clip that cuts between black and white frames waits for the reader. */
  document.querySelectorAll('video[data-hover]').forEach(function (video) {
    var play = function () {
      var attempt = video.play();
      if (attempt && attempt.catch) attempt.catch(function () {});
    };
    var toggle = function () { if (video.paused) play(); else video.pause(); };
    video.addEventListener('pointerenter', function (event) { if (event.pointerType === 'mouse' && !still) play(); });
    video.addEventListener('pointerleave', function (event) { if (event.pointerType === 'mouse') video.pause(); });
    video.addEventListener('click', toggle);
    video.addEventListener('keydown', function (event) {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      toggle();
    });
  });

  /* The hero buttons choose which form the point cloud takes. */
  var forms = Array.from(document.querySelectorAll('[data-form]'));
  var mark = function (index) {
    forms.forEach(function (button) { button.setAttribute('aria-pressed', String(Number(button.dataset.form) === index)); });
  };
  forms.forEach(function (button) {
    var index = Number(button.dataset.form);
    button.addEventListener('click', function () {
      mark(index);
      document.dispatchEvent(new CustomEvent('hero:goto', { detail: { index: index } }));
    });
  });
  document.addEventListener('hero:shape', function (event) { mark(event.detail.index); });

  /* Collapsible sections. A section's button stands beside its title, and again at its end. */
  var switches = Array.from(document.querySelectorAll('.explore-button'));
  var unfold = function (target, open) {
    document.body.classList.toggle('show-' + target, open);
    switches.forEach(function (button) {
      if (button.dataset.target !== target) return;
      button.textContent = open ? button.dataset.less : button.dataset.more;
      button.setAttribute('aria-expanded', String(open));
    });
    if (!open || still) return;
    /* What was folded away comes in one after another. */
    document.querySelectorAll('[data-collapsible="' + target + '"]').forEach(function (item, i) {
      item.style.setProperty('--turn', Math.min(i, 10));
      item.classList.add('unfolding');
      item.addEventListener('animationend', function done(event) {
        if (event.target !== item) return;
        item.classList.remove('unfolding');
        item.removeEventListener('animationend', done);
      });
    });
  };
  switches.forEach(function (button) {
    button.addEventListener('click', function () {
      var open = button.getAttribute('aria-expanded') !== 'true';
      var before = button.getBoundingClientRect().top;
      unfold(button.dataset.target, open);
      /* Closing from the end of a long list must not carry the reader off to another section. */
      if (!open) window.scrollBy({ top: button.getBoundingClientRect().top - before, behavior: 'instant' });
    });
  });
  /* A link may point at something that is folded away. */
  var reveal = function () {
    var id = decodeURIComponent(window.location.hash.slice(1));
    var place = id && document.getElementById(id), item = place && place.closest('[data-collapsible]');
    if (!item || item.offsetHeight) return;
    unfold(item.dataset.collapsible, true);
    /* A project belongs in the middle, where the stage shows its picture. */
    place.scrollIntoView({ block: place.matches('.work') ? 'center' : 'start' });
  };
  window.addEventListener('hashchange', reveal);
  reveal();

  /* The 3D figure loads in its place once the reader comes to its section, its picture standing in until then.
     Readers who save data ask for it with a click. Without scripts or WebGL the picture stays, and its link opens
     the model file. */
  document.querySelectorAll('[data-model]').forEach(function (link) {
    var load = function (asked) {
      if (link.classList.contains('loading')) return;
      link.classList.add('loading');
      /* The pictures come first: the model is large and would hold them up on a slow line. */
      var pictures = Array.from(link.closest('.misc-model').querySelectorAll('img'), function (image) {
        image.loading = 'eager';
        return image.decode().catch(function () {});
      });
      Promise.all(pictures).then(function () { return import('../vendor/model-viewer.min.js'); }).then(function () {
        var viewer = link.nextElementSibling.content.querySelector('model-viewer').cloneNode(true);
        var progress = viewer.querySelector('.model-progress'), words = progress.textContent;
        var turn = function () { viewer.toggleAttribute('auto-rotate', !still && !paused()); };
        turn();
        document.addEventListener('motion:change', turn);
        viewer.addEventListener('progress', function (event) { progress.textContent = words + ' ' + Math.round(event.detail.totalProgress * 100) + '%'; });
        viewer.addEventListener('load', function () { viewer.classList.add('model-ready'); });
        viewer.addEventListener('error', function () { viewer.classList.add('model-failed'); });
        viewer.addEventListener('camera-change', function (event) { if (event.detail.source === 'user-interaction') viewer.classList.add('turned'); });
        link.replaceWith(viewer);
        if (asked) viewer.focus();
      }).catch(function () {
        link.classList.remove('loading');
        if (asked) window.location.href = link.href;
      });
    };
    if (!window.WebGL2RenderingContext || !document.createElement('canvas').getContext('webgl2')) return;
    link.addEventListener('click', function (event) {
      if (event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      load(true);
    });
    if (!('IntersectionObserver' in window) || (navigator.connection && navigator.connection.saveData)) return;
    new IntersectionObserver(function (entries, self) {
      if (!entries[0].isIntersecting) return;
      self.disconnect();
      (window.requestIdleCallback || window.setTimeout)(function () { load(false); });
    }).observe(link.closest('[data-carousel]'));
  });

  /* The scene rebuilt from a photo: stills taken all round it, turned by hand. The stills load when the
     section is near; the first time it is seen, the scene swings once to show that it turns. */
  document.querySelectorAll('[data-turntable]').forEach(function (table) {
    var count = +table.dataset.frames, front = +table.dataset.front, low = +table.getAttribute('aria-valuemin'), high = +table.getAttribute('aria-valuemax');
    var picture = table.querySelector('img'), canvas = document.createElement('canvas'), pen = canvas.getContext('2d');
    var stills = [], ready = false, at = front, goal = front, shown = -1, frame = 0, held = null, swing = 0, swung = false, seen = false;
    canvas.width = 1120; canvas.height = 960; canvas.hidden = true;
    canvas.setAttribute('aria-hidden', 'true');
    picture.after(canvas);
    var limit = function (value) { return Math.max(0, Math.min(count - 1, value)); };
    var draw = function () {
      var index = Math.round(at);
      if (index === shown) return;
      shown = index;
      pen.clearRect(0, 0, 1120, 960);
      pen.drawImage(stills[index], 0, 0, 1120, 960);
      var angle = Math.round(low + (high - low) * index / (count - 1));
      table.setAttribute('aria-valuenow', angle);
      table.setAttribute('aria-valuetext', angle + '°');
    };
    var step = function (now) {
      frame = 0;
      if (swing) {
        var t = (now - swing) / 5200;
        if (t >= 1) { swing = 0; goal = front; }
        else goal = front + Math.sin(t * Math.PI * 2) * 17 * Math.sin(t * Math.PI);
      }
      at += (goal - at) * (still ? 1 : 0.16);
      if (Math.abs(goal - at) < 0.02) at = goal;
      draw();
      if (swing || at !== goal) frame = window.requestAnimationFrame(step);
    };
    var wake = function () { if (ready && !frame) frame = window.requestAnimationFrame(step); };
    var greet = function () {
      if (!ready || !seen || swung || still || paused()) return;
      swung = true;
      swing = performance.now();
      wake();
    };
    var load = function () {
      if (stills.length) return;
      var jobs = [];
      for (var i = 0; i < count; i += 1) {
        stills[i] = new Image();
        stills[i].src = table.dataset.turntable + (i < 10 ? '0' : '') + i + '.webp';
        jobs.push(stills[i].decode());
      }
      Promise.all(jobs).then(function () {
        ready = true;
        draw();
        canvas.hidden = false;
        table.classList.add('turning');
        greet();
        wake();
      }).catch(function () { table.classList.add('turned'); });
    };
    var turn = function (value) { swing = 0; swung = true; goal = limit(value); table.classList.add('turned'); wake(); };

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries, self) {
        if (entries[0].isIntersecting) { self.disconnect(); load(); }
      }, { rootMargin: '60% 0px' }).observe(table);
      new IntersectionObserver(function (entries) {
        seen = entries[0].isIntersecting;
        if (seen) greet();
      }, { threshold: 0.7 }).observe(table);
    } else {
      load();
    }
    table.addEventListener('pointerdown', function (event) {
      if (event.button) return;
      load();
      held = { x: event.clientX, from: swing ? at : goal };
      table.setPointerCapture(event.pointerId);
    });
    table.addEventListener('pointermove', function (event) {
      if (held && ready && Math.abs(event.clientX - held.x) > 2) turn(held.from - (event.clientX - held.x) / table.clientWidth * count * 1.1);
    });
    ['pointerup', 'pointercancel'].forEach(function (type) { table.addEventListener(type, function () { held = null; }); });
    table.addEventListener('keydown', function (event) {
      var to = { ArrowLeft: goal - 2, ArrowRight: goal + 2, Home: 0, End: count - 1 }[event.key];
      if (to === undefined) return;
      event.preventDefault();
      load();
      turn(to);
    });
  });

  /* The third-party counter sometimes refuses to load; leave no broken image behind. */
  document.querySelectorAll('.visit-counter img').forEach(function (image) {
    var hide = function () { image.parentNode.hidden = true; };
    if (image.complete && !image.naturalWidth) hide();
    image.addEventListener('error', hide);
  });

  document.querySelectorAll('[data-carousel]').forEach(function (carousel) {
    var viewport = carousel.querySelector('[data-carousel-viewport]');
    var cards = Array.from(carousel.querySelectorAll('.misc-model'));
    var status = carousel.querySelector('[data-carousel-status]');
    var current = 0;
    var go = function (index) {
      current = (index + cards.length) % cards.length;
      viewport.scrollTo({ left: cards[current].offsetLeft - cards[0].offsetLeft, behavior: still ? 'auto' : 'smooth' });
    };
    carousel.querySelector('[data-carousel-prev]').addEventListener('click', function () { go(current - 1); });
    carousel.querySelector('[data-carousel-next]').addEventListener('click', function () { go(current + 1); });
    viewport.addEventListener('keydown', function (event) {
      if (event.target !== viewport || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
      event.preventDefault();
      go(current + (event.key === 'ArrowLeft' ? -1 : 1));
    });
    viewport.addEventListener('scroll', function () {
      window.requestAnimationFrame(function () {
        var step = cards.length > 1 ? cards[1].offsetLeft - cards[0].offsetLeft : 1;
        current = Math.max(0, Math.min(cards.length - 1, Math.round(viewport.scrollLeft / step)));
        status.textContent = (current + 1) + ' / ' + cards.length;
      });
    }, { passive: true });
  });
})();
