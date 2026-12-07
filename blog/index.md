---
layout: default
title: Blog
lang: en
section: blog
permalink: /blog/
language_en: /blog/
language_zh: /blog/zh/
---

# Blog

Learning notes, reflections, and research insights.

{% if site.posts.size > 0 %}
{% for post in site.posts %}
- [{{ post.title | escape }}]({{ post.url | relative_url }}) — {{ post.date | date: "%Y-%m-%d" }}
{% endfor %}
{% else %}
No posts yet. Check back soon!
{% endif %}