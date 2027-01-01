# 台北找餐廳（taipei-food-finder）

用多種條件交叉篩選台北的餐廳，資料即時來自 Google Maps。純靜態網頁，沒有伺服器，也不用建置。

## 能篩什麼

- **地點：** 12 個行政區複選，或捷運站、目前位置附近 300 公尺到 3 公里
- **料理：** 49 種，可複選，再加關鍵字
- **評分、評論數、價位、每人預算**
- **營業時間：** 現在，或指定星期和時間，還能要求之後至少再開多久
- **店家特色：** 34 項，包含用餐方式、餐點、場合、付款、停車、無障礙。每項可選「要」或「不要」，也能切換全部符合或符合一項就好
- **店家類型、排除的字**

Google 沒有標示的項目不會被當成「沒有」，這些店會另外列出並註明缺哪一項。

## 資料怎麼來

| 用途 | 服務 |
| --- | --- |
| 精準篩選 | Places API (New) 的 Text Search |
| 用一句話提問 | Google 地圖 MCP（`mapstools.googleapis.com/mcp` 的 `search_places`） |
| 地圖 | Maps JavaScript API |

MCP 只回傳文字摘要、店家編號和連結，沒有評分、預算、營業時間等欄位，所以篩選器用 Places API。MCP 找到的店可以按一下帶進篩選。

Google 每個查詢最多回 60 家，所以結果不是台北全部的餐廳。

## 本機執行

```sh
python3 -m http.server 8000
```

打開 <http://localhost:8000>。沒有金鑰時顯示編造的示範資料。

## 金鑰

在網頁的「設定」輸入，只存在瀏覽器裡。**不要把金鑰寫進程式碼或提交到這個 repo。**

1. 試用可以申請 [Maps Demo Key](https://developers.google.com/maps/demo-key)，不用綁信用卡，只能測試用。
2. 長期使用要在 Google Cloud 啟用計費，並啟用 Places API (New)、Maps JavaScript API、Maps Experience agent tools。
3. 金鑰的應用程式限制選「網站」，填網頁的網址；API 限制只勾上面三項。
4. 調低每日配額。網頁自己也有每日上限，預設每種服務 90 次，但只管目前這個瀏覽器。

放在 `帳號.github.io` 底下的網站共用同一個瀏覽器儲存空間，所以同帳號的其他頁面也讀得到記在裝置上的金鑰。

## 遵守 Google 的規定

- 查到的店家資料只留在記憶體，不存檔、不提交
- 店家只標在 Google 地圖上，並標示資料來自 Google Maps

## 測試

```sh
npm test
```

欄位名稱依 Places API 的公開規格檢查過。真實查詢要有金鑰才能驗證。
