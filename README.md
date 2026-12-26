# Treino Bike

App de treino para bike indoor com estrada e paisagens em 3D. A velocidade recebida por Bluetooth move o ciclista por serra, litoral e cerrado.

## Usar

Abra o endereço https do app no Chrome, no Android ou no computador. Toque em **Polar H10** e em **Bike** para conectar, ou em **Simular sensores** para experimentar. No Android, o menu do Chrome tem **Adicionar à tela inicial**.

No computador também funciona sem publicar: `python -m http.server` nesta pasta e `http://localhost:8000`.

iPhone: Safari e Chrome não dão acesso ao Bluetooth.

## Dados

As sessões ficam só no navegador do aparelho. Cada endereço e cada aparelho tem o seu histórico; use **Sessões > Salvar backup** para levar de um para outro. Limpar os dados do navegador apaga tudo.

## Sensores

- Frequência cardíaca: serviço Bluetooth 0x180D (Polar H10).
- Velocidade e cadência: serviço CSC 0x1816, enviado pelo ESP32 com `firmware/wct_cadencia/wct_cadencia.ino`.

A velocidade é virtual e a potência não é medida. As subidas não mudam a carga da bike: o app só sugere quando ajustar.

## Arquivos

- `app.js`: sensores, treino, histórico e painel
- `percurso.js`: curvas, relevo e troca de paisagens
- `mundo.js`: cena 3D, com three.js 0.180.0 (licença MIT) em `vendor/`
- `sw.js`: abre sem internet

Fonte Overpass, licença SIL OFL 1.1.
