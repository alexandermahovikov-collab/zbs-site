import './fx.js';
import { mount } from './dc.js';
import { Component } from './site.js';
import clients from './ext-clients.js';
import about from './ext-about.js';
import partners from './ext-partners.js';

const EXT = { clients, about, partners };
const want = (document.body.dataset.exts || '').split(' ').filter(Boolean);
want.forEach(k => EXT[k] && EXT[k](Component));   // same order as in the prototype: clients, then about
const start = () => mount(Component, document.querySelector('.pw') || document.body);
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
else start();
