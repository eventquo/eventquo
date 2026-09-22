/* EventQuo Chat Widget — served from the app so every site gets updates automatically.
   Embed snippet only supplies orgId + backend URL/key; look & feel and behaviour live here. */
(function () {
  if (window.EventQuoWidget) return;

  var POLL_MESSAGES_MS = 5000;
  var POLL_AVAILABILITY_MS = 45000;
  var POLL_CONFIG_MS = 300000;

  var ICONS = {
    "chat-dots":
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    "life-preserver":
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/><line x1="4.9" y1="4.9" x2="9.2" y2="9.2"/><line x1="14.8" y1="14.8" x2="19.1" y2="19.1"/><line x1="14.8" y1="9.2" x2="19.1" y2="4.9"/><line x1="4.9" y1="19.1" x2="9.2" y2="14.8"/></svg>',
    envelope:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/></svg>',
    telephone:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.9.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
    close:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>'
  };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  var W = {
    _booted: false,

    init: function (cfg) {
      if (this._booted || !cfg || !cfg.orgId) return;
      this._booted = true;

      this.orgId = cfg.orgId;
      this.fnUrl = (cfg.supabaseUrl || "").replace(/\/$/, "") + "/functions/v1/guest-chat";
      this.key = cfg.supabaseKey || "";
      this.config = {
        primary_color: cfg.color || "#131919",
        icon_type: cfg.icon || "chat-dots",
        position: cfg.position || "bottom-right",
        welcome_message: cfg.welcome || "Hi! How can we help you?",
        custom_fields: cfg.fields || []
      };
      this.people = [];
      this.available = false;
      this.open = false;
      this.messages = [];
      this.clientId = null;
      this.token = null;

      try {
        this.clientId = sessionStorage.getItem("eq_widget_client_id");
        this.token = sessionStorage.getItem("eq_widget_token");
      } catch (e) {}

      this._mount();
      this._loadConfig();
      this._loadAvailability();
      setInterval(this._loadConfig.bind(this), POLL_CONFIG_MS);
      setInterval(this._loadAvailability.bind(this), POLL_AVAILABILITY_MS);
      setInterval(this._loadMessages.bind(this), POLL_MESSAGES_MS);
    },

    _call: function (action, payload) {
      return fetch(this.fnUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: this.key,
          Authorization: "Bearer " + this.key
        },
        body: JSON.stringify(Object.assign({ action: action }, payload || {}))
      })
        .then(function (r) {
          return r.json().catch(function () {
            return {};
          });
        })
        .catch(function () {
          return {};
        });
    },

    _loadConfig: function () {
      var self = this;
      this._call("get_widget_config", { org_id: this.orgId }).then(function (res) {
        if (res && res.config) {
          self.config = {
            primary_color: res.config.primary_color || self.config.primary_color,
            icon_type: res.config.icon_type || self.config.icon_type,
            position: res.config.position || self.config.position,
            welcome_message: res.config.welcome_message || self.config.welcome_message,
            custom_fields: res.config.custom_fields || []
          };
          self._render();
        }
      });
    },

    _loadAvailability: function () {
      var self = this;
      this._call("get_availability", { org_id: this.orgId }).then(function (res) {
        self.available = !!(res && res.available);
        self.people = (res && res.people) || [];
        self._render();
      });
    },

    // Someone is online: the visitor can type right away. The conversation is only
    // created once they actually send their first message.
    _startAnon: function (cb) {
      if (this.clientId) return cb(this.clientId);
      if (this.startingAnon) return cb(null);
      var self = this;
      this.startingAnon = true;
      this._call("start_session", { org_id: this.orgId, anonymous: true }).then(function (res) {
        self.startingAnon = false;
        if (res && res.client_id) {
          self.clientId = res.client_id;
          self.token = res.session_token;
          try {
            sessionStorage.setItem("eq_widget_client_id", res.client_id);
            sessionStorage.setItem("eq_widget_token", res.session_token);
          } catch (e) {}
          cb(res.client_id);
        } else {
          cb(null);
        }
      });
    },



    _loadMessages: function () {
      if (!this.clientId || !this.token || !this.open) return;
      var self = this;
      this._call("get_messages", { client_id: this.clientId, session_token: this.token }).then(function (res) {
        if (res && res.messages) {
          var changed = res.messages.length !== self.messages.length;
          self.messages = res.messages;
          if (changed) self._render();
        }
      });
    },

    _mount: function () {
      var host = document.createElement("div");
      host.id = "eventquo-chat-widget";
      document.body.appendChild(host);
      this.root = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;

      var style = document.createElement("style");
      style.textContent = [
        ":host,*{box-sizing:border-box}",
        ".wrap{position:fixed;bottom:20px;z-index:2147483000;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif}",
        ".wrap.right{right:20px}.wrap.left{left:20px}",
        ".bubble{width:56px;height:56px;border-radius:9999px;border:none;cursor:pointer;color:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 8px 24px rgba(0,0,0,.25);transition:background-color .3s ease,transform .15s ease}",
        ".bubble:hover{transform:scale(1.05)}",
        ".bubble svg{width:26px;height:26px}",
        ".panel{width:360px;max-width:calc(100vw - 32px);height:520px;max-height:calc(100vh - 120px);background:#fff;border-radius:16px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 20px 50px rgba(0,0,0,.28);margin-bottom:12px}",
        ".head{padding:14px 16px;color:#fff;display:flex;align-items:flex-start;justify-content:space-between;gap:8px}",
        ".head h3{margin:0;font-size:15px;font-weight:600}",
        ".head p{margin:2px 0 0;font-size:12px;opacity:.8}",
        ".x{background:transparent;border:none;color:#fff;cursor:pointer;padding:2px;opacity:.85}.x svg{width:18px;height:18px}",
        ".avail{display:flex;align-items:center;gap:8px;padding:10px 16px;background:#f5f6f7;border-bottom:1px solid #e7e8ea;font-size:12.5px;color:#3d4147}",
        ".dot{width:8px;height:8px;border-radius:9999px;flex:none}",
        ".on{background:#22c55e;box-shadow:0 0 0 3px rgba(34,197,94,.2)}.off{background:#9aa0a6}",
        ".avs{display:flex;margin-right:2px}",
        ".av{width:22px;height:22px;border-radius:9999px;border:2px solid #fff;margin-left:-6px;object-fit:cover;background:#d7dade;font-size:10px;color:#3d4147;display:flex;align-items:center;justify-content:center;font-weight:600}",
        ".av:first-child{margin-left:0}",
        ".body{flex:1;overflow-y:auto;padding:16px;background:#fff}",
        ".lead label{display:block;font-size:12px;color:#5a5f66;margin:10px 0 4px}",
        ".lead input,.lead select,.lead textarea{width:100%;padding:10px 12px;border:1px solid #d9dcdf;border-radius:8px;font-size:14px;outline:none;font-family:inherit}",
        ".lead input:focus,.lead select:focus,.lead textarea:focus{border-color:#9aa0a6}",
        ".btn{width:100%;margin-top:14px;padding:11px 14px;border:none;border-radius:8px;color:#fff;font-size:14px;font-weight:600;cursor:pointer}",
        ".welcome{font-size:13.5px;color:#5a5f66;margin:0 0 6px}",
        ".msg{max-width:80%;padding:9px 12px;border-radius:14px;font-size:14px;line-height:1.4;margin-bottom:10px;white-space:pre-wrap;word-break:break-word}",
        ".mine{margin-left:auto;color:#fff;border-bottom-right-radius:4px}",
        ".theirs{background:#f1f2f4;color:#22262b;border-bottom-left-radius:4px}",
        ".composer{display:flex;gap:8px;padding:12px;border-top:1px solid #e7e8ea;background:#fff}",
        ".composer input{flex:1;padding:10px 12px;border:1px solid #d9dcdf;border-radius:9999px;font-size:14px;outline:none}",
        ".send{border:none;border-radius:9999px;padding:0 16px;color:#fff;font-weight:600;font-size:13px;cursor:pointer}"
      ].join("");
      this.root.appendChild(style);

      this.wrap = document.createElement("div");
      this.root.appendChild(this.wrap);
      this._render();
    },

    _availHtml: function () {
      if (this.available && this.people.length) {
        var shown = this.people.slice(0, 3);
        var avs = shown
          .map(function (p) {
            return p.avatar_url
              ? '<img class="av" src="' + esc(p.avatar_url) + '" alt="' + esc(p.name) + '">'
              : '<span class="av">' + esc((p.name || "?").charAt(0).toUpperCase()) + "</span>";
          })
          .join("");
        var names = shown
          .map(function (p) {
            return esc(p.name);
          })
          .join(", ");
        var extra = this.people.length > 3 ? " +" + (this.people.length - 3) + " more" : "";
        var verb = shown.length === 1 && !extra ? " is available now" : " are available now";
        return (
          '<div class="avail"><span class="dot on"></span><span class="avs">' +
          avs +
          "</span><span>" +
          names +
          extra +
          verb +
          "</span></div>"
        );
      }
      return '<div class="avail"><span class="dot off"></span><span>We\u2019re away right now \u2014 leave a message and we\u2019ll reply by email.</span></div>';
    },

    _render: function () {
      var c = this.config;
      var color = c.primary_color || "#131919";
      var bubbleColor = this.available ? "#16a34a" : color;
      this.wrap.className = "wrap " + (c.position === "bottom-left" ? "left" : "right");

      var panel = "";
      if (this.open) {
        var inner;
        if ((this.clientId && this.token) || this.available) {
          var msgs = this.messages
            .map(function (m) {
              var mine = m.sender_role === "client";
              return (
                '<div class="msg ' +
                (mine ? "mine" : "theirs") +
                '"' +
                (mine ? ' style="background:' + esc(color) + '"' : "") +
                ">" +
                esc(m.content) +
                "</div>"
              );
            })
            .join("");
          inner =
            '<div class="body" id="body">' +
            (msgs || '<p class="welcome">' + esc(c.welcome_message) + "</p>") +
            "</div>" +
            '<form class="composer" id="composer"><input id="msg" placeholder="Type a message…" autocomplete="off"><button class="send" type="submit" style="background:' +
            esc(color) +
            '">Send</button></form>';
        } else {
          var extras = (c.custom_fields || [])
            .map(function (f, i) {
              var id = "cf" + i;
              var label = esc(f.label || "Field") + (f.required ? " *" : "");
              if (f.type === "textarea")
                return '<label for="' + id + '">' + label + '</label><textarea id="' + id + '" rows="3" data-label="' + esc(f.label) + '"' + (f.required ? " required" : "") + "></textarea>";
              if (f.type === "select")
                return (
                  '<label for="' + id + '">' + label + '</label><select id="' + id + '" data-label="' + esc(f.label) + '"' + (f.required ? " required" : "") + '><option value="">Select…</option>' +
                  (f.options || [])
                    .map(function (o) {
                      return "<option>" + esc(o) + "</option>";
                    })
                    .join("") +
                  "</select>"
                );
              var t = f.type === "email" ? "email" : f.type === "phone" ? "tel" : "text";
              return '<label for="' + id + '">' + label + '</label><input id="' + id + '" type="' + t + '" data-label="' + esc(f.label) + '"' + (f.required ? " required" : "") + ">";
            })
            .join("");
          inner =
            '<div class="body"><form class="lead" id="lead"><p class="welcome">' +
            esc(c.welcome_message) +
            '</p><label for="fn">First Name *</label><input id="fn" required><label for="ln">Last Name *</label><input id="ln" required><label for="em">Email *</label><input id="em" type="email" required><label for="ph">Phone (optional)</label><input id="ph" type="tel">' +
            extras +
            '<button class="btn" type="submit" style="background:' +
            esc(color) +
            '">Start Chat</button></form></div>';
        }

        panel =
          '<div class="panel"><div class="head" style="background:' +
          esc(color) +
          '"><div><h3>Chat with us</h3><p>We typically reply within minutes</p></div><button class="x" id="close">' +
          ICONS.close +
          "</button></div>" +
          this._availHtml() +
          inner +
          "</div>";
      }

      this.wrap.innerHTML =
        panel +
        '<button class="bubble" id="toggle" aria-label="Chat" style="background:' +
        esc(bubbleColor) +
        '">' +
        (this.open ? ICONS.close : ICONS[c.icon_type] || ICONS["chat-dots"]) +
        "</button>";

      var self = this;
      var t = this.root.getElementById ? this.root.getElementById("toggle") : this.wrap.querySelector("#toggle");
      var q = function (id) {
        return self.wrap.querySelector("#" + id);
      };
      (t || q("toggle")).onclick = function () {
        self.open = !self.open;
        self._render();
        if (self.open) {
          self._loadAvailability();
          self._loadMessages();
        }

      };
      if (q("close")) q("close").onclick = function () {
        self.open = false;
        self._render();
      };
      if (q("lead")) q("lead").onsubmit = function (e) {
        e.preventDefault();
        self._startSession();
      };
      if (q("composer")) q("composer").onsubmit = function (e) {
        e.preventDefault();
        self._send();
      };
      var body = q("body");
      if (body) body.scrollTop = body.scrollHeight;
    },

    _startSession: function () {
      var self = this;
      var q = function (id) {
        return self.wrap.querySelector("#" + id);
      };
      var custom = {};
      Array.prototype.forEach.call(this.wrap.querySelectorAll("[data-label]"), function (el) {
        if (el.value) custom[el.getAttribute("data-label")] = el.value;
      });
      var btn = this.wrap.querySelector(".btn");
      if (btn) {
        btn.disabled = true;
        btn.textContent = "Starting…";
      }
      this._call("start_session", {
        org_id: this.orgId,
        first_name: q("fn").value,
        last_name: q("ln").value,
        email: q("em").value,
        phone: q("ph").value,
        custom_data: custom
      }).then(function (res) {
        if (res && res.client_id) {
          self.clientId = res.client_id;
          self.token = res.session_token;
          try {
            sessionStorage.setItem("eq_widget_client_id", res.client_id);
            sessionStorage.setItem("eq_widget_token", res.session_token);
          } catch (e) {}
          self.messages = [];
          self._render();
          self._loadMessages();
        } else if (btn) {
          btn.disabled = false;
          btn.textContent = "Start Chat";
        }
      });
    },

    _send: function () {
      var input = this.wrap.querySelector("#msg");
      var text = input && input.value.trim();
      if (!text) return;
      input.value = "";
      this.messages = this.messages.concat([{ id: "tmp" + Date.now(), content: text, sender_role: "client" }]);
      this._render();
      var self = this;
      var deliver = function (clientId) {
        if (!clientId) return;
        self._call("send_message", {
          client_id: clientId,
          session_token: self.token,
          content: text
        }).then(function () {
          self._loadMessages();
        });
      };
      if (this.clientId && this.token) deliver(this.clientId);
      else this._startAnon(deliver);
    }

  };

  window.EventQuoWidget = W;
})();
