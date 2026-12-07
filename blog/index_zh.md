---
layout: default
title: 博客
lang: zh
section: blog
permalink: /blog/zh/
language_en: /blog/
language_zh: /blog/zh/
---

# 博客

记录学习笔记、思考与研究体会。

{% if site.posts.size > 0 %}
{% for post in site.posts %}
- [{{ post.title | escape }}]({{ post.url | relative_url }}) — {{ post.date | date: "%Y-%m-%d" }}
{% endfor %}
{% else %}
暂时还没有文章，敬请期待。
{% endif %}