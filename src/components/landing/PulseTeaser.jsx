import React from "react";
import { Link } from "react-router-dom";
import "./PulseTeaser.css";

// Static orthographic land contours derived offline from shared/pulse/world-lowres.json.
// Made with Natural Earth (public domain); no geometry or activity data loads at runtime.
export const globeRelief = (
  <div className="pulse-teaser__art" aria-hidden="true">
    <div className="pulse-teaser__orbit pulse-teaser__orbit--outer" />
    <div className="pulse-teaser__orbit pulse-teaser__orbit--inner" />
    <div className="pulse-teaser__globe">
      <svg viewBox="0 0 400 400" fill="none" focusable="false">
        <g className="pulse-teaser__land">
          <path d="M254 11Q250 8 263 12Q276 16 290 23Q304 30 323 45Q342 60 345 66Q348 72 350 72Q352 72 353 76Q354 80 356 80Q358 80 358 82Q358 84 361 86Q364 88 372 102Q380 116 382 132Q384 148 388 153Q392 158 393 168Q394 178 391 174Q388 170 386 171Q384 172 383 167Q382 162 380 164Q378 166 377 161Q376 156 371 152Q366 148 364 151Q362 154 363 157Q364 160 362 168Q360 176 358 177Q356 178 358 187Q360 196 357 201Q354 206 347 192Q340 178 339 172Q338 166 334 167Q330 168 330 165Q330 162 326 161Q322 160 321 158Q320 156 307 157Q294 158 294 156Q294 154 292 154Q290 154 287 156Q284 158 279 153Q274 148 271 148Q268 148 268 151Q268 154 272 157Q276 160 276 162Q276 164 278 162Q280 160 280 163Q280 166 284 166Q288 166 289 163Q290 160 292 160Q294 160 295 163Q296 166 299 166Q302 166 302 174Q302 182 300 182Q298 182 297 186Q296 190 293 190Q290 190 288 194Q286 198 280 200Q274 202 273 204Q272 206 266 207Q260 208 261 212Q262 216 274 212Q286 208 286 213Q286 218 282 227Q278 236 267 246Q256 256 256 258Q256 260 254 260Q252 260 250 264Q248 268 250 285Q252 302 242 308Q232 314 233 319Q234 324 233 326Q232 328 228 329Q224 330 224 334Q224 338 221 339Q218 340 217 343Q216 346 210 349Q204 352 194 353Q184 354 181 348Q178 342 174 339Q170 336 168 328Q166 320 161 315Q156 310 159 298Q162 286 159 277Q156 268 150 262Q144 256 146 253Q148 250 148 245Q148 240 146 238Q144 236 140 237Q136 238 134 234Q132 230 112 231Q92 232 85 224Q78 216 79 214Q80 212 76 206Q72 200 72 194Q72 188 74 186Q76 184 77 174Q78 164 85 156Q92 148 97 147Q102 146 104 140Q106 134 110 133Q114 132 115 130Q116 128 123 129Q130 130 133 128Q136 126 148 126Q160 126 161 130Q162 134 160 136Q158 138 169 144Q180 150 183 150Q186 150 187 146Q188 142 191 142Q194 142 197 145Q200 148 214 148Q228 148 229 139Q230 130 218 130Q206 130 206 128Q206 126 204 127Q202 128 202 126Q202 124 204 124Q206 124 206 122Q206 120 204 121Q202 122 202 119Q202 116 200 116Q198 116 198 118Q198 120 196 119Q194 118 196 122Q198 126 194 128Q190 130 192 127Q194 124 191 124Q188 124 187 119Q186 114 181 111Q176 108 176 105Q176 102 173 102Q170 102 170 105Q170 108 176 113Q182 118 180 118Q178 118 179 120Q180 122 176 125Q172 128 169 126Q166 124 171 124Q176 124 176 121Q176 118 172 116Q168 114 165 109Q162 104 158 106Q154 108 150 107Q146 106 146 108Q146 110 142 111Q138 112 134 118Q130 124 124 125Q118 126 118 124Q118 122 115 122Q112 122 112 119Q112 116 115 113Q118 110 118 106Q118 102 128 102Q138 102 139 99Q140 96 137 92Q134 88 138 89Q142 90 142 88Q142 86 144 87Q146 88 151 86Q156 84 157 81Q158 78 163 78Q168 78 168 74Q168 70 172 71Q176 72 176 68Q176 64 171 65Q166 66 166 62Q166 58 170 55Q174 52 176 53Q178 54 182 48Q186 42 188 43Q190 44 190 42Q190 40 199 39Q208 38 217 42Q226 46 225 44Q224 42 227 43Q230 44 231 42Q232 40 235 40Q238 40 238 38Q238 36 244 37Q250 38 246 36Q242 34 242 32Q242 30 245 30Q248 30 247 24Q246 18 244 17Q242 16 247 16Q252 16 254 18Q256 20 257 17Q258 14 254 11Z" />
          <path d="M167 6Q166 4 168 4Q170 4 169 7Q168 10 172 9Q176 8 175 11Q174 14 177 14Q180 14 179 17Q178 20 172 22Q166 24 165 26Q164 28 159 28Q154 28 154 30Q154 32 152 30Q150 28 150 31Q150 34 137 35Q124 36 116 40Q108 44 111 39Q114 34 133 26Q152 18 152 16Q152 14 154 14Q156 14 156 10Q156 6 160 8Q164 10 166 9Q168 8 167 6Z" />
          <path d="M109 26Q110 24 111 25Q112 26 105 30Q98 34 99 36Q100 38 95 40Q90 42 84 50Q78 58 75 55Q72 52 70 53Q68 54 70 56Q72 58 68 59Q64 60 63 64Q62 68 60 68Q58 68 58 66Q58 64 55 67Q52 70 55 65Q58 60 61 59Q64 58 70 51Q76 44 80 43Q84 42 84 40Q84 38 87 36Q90 34 92 35Q94 36 95 34Q96 32 102 30Q108 28 109 26Z" />
          <path d="M145 69Q144 62 148 62Q152 62 150 65Q148 68 150 73Q152 78 151 81Q150 84 144 84Q138 84 139 80Q140 76 143 76Q146 76 145 69ZM134 71Q136 70 139 70Q142 70 141 73Q140 76 135 78Q130 80 131 76Q132 72 134 71Z" />
          <path d="M231 100Q232 96 228 97Q224 98 226 101Q228 104 225 105Q222 106 221 103Q220 100 217 99Q214 98 210 104Q206 110 208 112Q210 114 208 116Q206 118 209 118Q212 118 216 115Q220 112 230 114Q240 116 241 113Q242 110 236 107Q230 104 231 100Z" />
          <path d="M225 155Q224 152 223 154Q222 156 225 158Q228 160 231 168Q234 176 237 178Q240 180 240 185Q240 190 242 190Q244 190 245 194Q246 198 253 203Q260 208 259 201Q258 194 251 187Q244 180 244 177Q244 174 241 172Q238 170 236 165Q234 160 232 158Q230 156 228 157Q226 158 225 155Z" />
          <path d="M275 295Q278 290 280 290Q282 290 282 295Q282 300 280 301Q278 302 274 313Q270 324 268 326Q266 328 262 328Q258 328 260 316Q262 304 267 302Q272 300 275 295ZM2 200Q2 180 5 186Q8 192 8 204Q8 216 19 231Q30 246 30 253Q30 260 28 264Q26 268 29 276Q32 284 32 289Q32 294 30 295Q28 296 31 301Q34 306 32 305Q30 304 20 282Q10 260 6 240Q2 220 2 200Z" />
        </g>
        <g className="pulse-teaser__grid">
          <ellipse cx="200" cy="200" rx="73" ry="199" />
          <ellipse cx="200" cy="200" rx="143" ry="199" />
          <ellipse cx="200" cy="200" rx="199" ry="73" />
          <ellipse cx="200" cy="200" rx="199" ry="143" />
          <path d="M200 1v398M1 200h398" />
        </g>
      </svg>
    </div>
  </div>
);

function Horizon() {
  const grain = React.useId();
  return (
    <div className="pulse-horizon" aria-hidden="true" style={{ "--relief-fill": `url("#${grain}")` }}>
      <svg className="pulse-horizon__defs" width="0" height="0" focusable="false">
        <defs>
          <pattern id={grain} width="3.25" height="3.25" patternUnits="userSpaceOnUse">
            <rect width="3.25" height="3.25" fill="#729e90" fillOpacity=".46" />
            <circle cx="1.62" cy="1.62" r=".81" fill="#d8f4cc" fillOpacity=".84" />
          </pattern>
        </defs>
      </svg>
      {globeRelief}
      <div className="pulse-horizon__arc" />
    </div>
  );
}

export default function PulseTeaser({ isAuthenticated }) {
  const enabled = import.meta.env.VITE_PULSE_ENABLED === "true";
  const destination = isAuthenticated ? "/community" : enabled ? "/login?returnTo=%2Fcommunity" : "/docs#pulse";
  return (
    <section className="pulse-teaser" aria-labelledby="pulse-teaser-title">
      <div className="pulse-teaser__copy">
        <p className="pulse-teaser__eyebrow">
          The Pulse
          <span className="pulse-teaser__status">{enabled ? "Optional sharing" : "Offline"}</span>
        </p>
        <h2 id="pulse-teaser-title" className="pulse-teaser__title">
          <span>A shared view</span>
          <span>across time zones.</span>
        </h2>
        <p className="pulse-teaser__description">
          {enabled
            ? "Members can choose to share their presence and saved game completions by country."
            : "When available, members can choose to share their presence and saved game completions by country."}
          {" "}Your Story stays private.
        </p>
        <Link className="pulse-teaser__link" to={destination}>
          {isAuthenticated ? "Explore the map" : enabled ? "Sign in to explore The Pulse" : "About The Pulse"}
          <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" focusable="false">
            <path d="M4 10h12m-5-5 5 5-5 5" />
          </svg>
        </Link>
      </div>
      <Horizon />
    </section>
  );
}
