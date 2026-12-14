# data/privado/

Blocos **não públicos** (visibilidade `jogador` ou `mestre`) das fichas. Esta pasta está no
`.gitignore`: nada aqui vai para o repositório nem para o site publicado. No `npm run dev` local,
cada arquivo é mesclado com a ficha pública de mesmo slug.

Formato: `data/privado/<slug>.json`, com o mesmo slug de `data/personagens/<slug>.json`, contendo
só os blocos extras (todos opcionais):

```json
{
  "slug": "dakota",
  "habilidades": [ { "nome": "...", "descricao": "...", "visibilidade": "mestre" } ],
  "marcas_e_sequelas": [],
  "inventario": [],
  "notas": [ { "texto": "...", "visibilidade": "jogador" } ],
  "historico": []
}
```

`npm run validar` confere o formato e se a ficha pública com esse slug existe.
