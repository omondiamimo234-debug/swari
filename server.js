// server.ts
import "dotenv/config";
import crypto7 from "crypto";
import express from "express";
import fs8 from "fs";
import http from "http";
import path8 from "path";
import sharp from "sharp";
import { fileURLToPath as fileURLToPath3 } from "url";

// src/data/aiImageCdnMap.json
var aiImageCdnMap_default = {
  "slide_aviator_flight_1797796338496.jpg": {
    uuid: "14114d2e-a25a-445d-b4c7-8b56ff0eaf4b",
    url: "https://48uir294af.ucarecd.net/14114d2e-a25a-445d-b4c7-8b56ff0eaf4b/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/slide_aviator_flight_1797796338496.jpg"
  },
  "aviator_spribe_hero_1797762729836.jpg": {
    uuid: "d4e1ff1e-9c63-4f29-9471-54ab2761679c",
    url: "https://48uir294af.ucarecd.net/d4e1ff1e-9c63-4f29-9471-54ab2761679c/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/aviator_spribe_hero_1797762729836.jpg"
  },
  "casino_aero_biplane_1797534805310.jpg": {
    uuid: "5b5ac885-e216-4f17-a6e9-e7c659a85c59",
    url: "https://48uir294af.ucarecd.net/5b5ac885-e216-4f17-a6e9-e7c659a85c59/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/casino_aero_biplane_1797534805310.jpg"
  },
  "casino_aviarush_bluejet_1797534790708.jpg": {
    uuid: "0965821d-e2f2-4f4b-8e7f-14505421d18a",
    url: "https://48uir294af.ucarecd.net/0965821d-e2f2-4f4b-8e7f-14505421d18a/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/casino_aviarush_bluejet_1797534790708.jpg"
  },
  "casino_aviatrix_plane_1797534790441.jpg": {
    uuid: "3e57f3ed-99c3-40ad-8c09-11fd1b9478e3",
    url: "https://48uir294af.ucarecd.net/3e57f3ed-99c3-40ad-8c09-11fd1b9478e3/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/casino_aviatrix_plane_1797534790441.jpg"
  },
  "casino_avionix_jet_1797534787900.jpg": {
    uuid: "ef1512b1-6703-41fd-a223-24cb5a4a6816",
    url: "https://48uir294af.ucarecd.net/ef1512b1-6703-41fd-a223-24cb5a4a6816/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/casino_avionix_jet_1797534787900.jpg"
  },
  "casino_bazooka_missile_1797534790480.jpg": {
    uuid: "f0ddedd9-ca2f-48bd-8153-e72941a9e528",
    url: "https://48uir294af.ucarecd.net/f0ddedd9-ca2f-48bd-8153-e72941a9e528/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/casino_bazooka_missile_1797534790480.jpg"
  },
  "casino_book_of_dead_1797534809976.jpg": {
    uuid: "e9d7586a-79ec-4ca9-9ccc-12ae8e7e33b7",
    url: "https://48uir294af.ucarecd.net/e9d7586a-79ec-4ca9-9ccc-12ae8e7e33b7/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/casino_book_of_dead_1797534809976.jpg"
  },
  "casino_buffalo_king_1797534846581.jpg": {
    uuid: "c0699c2a-98ea-4351-944c-80a6297e9f69",
    url: "https://48uir294af.ucarecd.net/c0699c2a-98ea-4351-944c-80a6297e9f69/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/casino_buffalo_king_1797534846581.jpg"
  },
  "casino_cricketx_sixer_1797534790204.jpg": {
    uuid: "3f66f474-3860-4025-8ac7-a552dd62fd28",
    url: "https://48uir294af.ucarecd.net/3f66f474-3860-4025-8ac7-a552dd62fd28/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/casino_cricketx_sixer_1797534790204.jpg"
  },
  "casino_dragon_tiger_1797534847643.jpg": {
    uuid: "8d86404e-e01b-4d92-903b-91162732e67b",
    url: "https://48uir294af.ucarecd.net/8d86404e-e01b-4d92-903b-91162732e67b/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/casino_dragon_tiger_1797534847643.jpg"
  },
  "casino_footballx_match_1797534789865.jpg": {
    uuid: "6ff6953a-9823-4ad5-b732-1ec22e46208f",
    url: "https://48uir294af.ucarecd.net/6ff6953a-9823-4ad5-b732-1ec22e46208f/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/casino_footballx_match_1797534789865.jpg"
  },
  "casino_lightning_roulette_1797534846518.jpg": {
    uuid: "2d7255c7-7400-4cb5-aacd-6a7286b51b43",
    url: "https://48uir294af.ucarecd.net/2d7255c7-7400-4cb5-aacd-6a7286b51b43/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/casino_lightning_roulette_1797534846518.jpg"
  },
  "casino_limbo_laser_1797534807741.jpg": {
    uuid: "9b86b852-2de7-467d-a32f-ef0e2a4026fd",
    url: "https://48uir294af.ucarecd.net/9b86b852-2de7-467d-a32f-ef0e2a4026fd/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/casino_limbo_laser_1797534807741.jpg"
  },
  "casino_mega_wheel_1797534806400.jpg": {
    uuid: "0caf8801-bca4-4c59-b8a0-8fcce5ddb83e",
    url: "https://48uir294af.ucarecd.net/0caf8801-bca4-4c59-b8a0-8fcce5ddb83e/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/casino_mega_wheel_1797534806400.jpg"
  },
  "casino_pepeta_rocket_1797534787439.jpg": {
    uuid: "aa318980-9b54-460d-a297-1e8f410343b3",
    url: "https://48uir294af.ucarecd.net/aa318980-9b54-460d-a297-1e8f410343b3/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/casino_pepeta_rocket_1797534787439.jpg"
  },
  "casino_pick_a_box_1797534849252.jpg": {
    uuid: "ee84797c-7db4-4830-9042-9a2edfa37cd1",
    url: "https://48uir294af.ucarecd.net/ee84797c-7db4-4830-9042-9a2edfa37cd1/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/casino_pick_a_box_1797534849252.jpg"
  },
  "casino_plinko_pyramid_1797534805206.jpg": {
    uuid: "c5a582da-9e83-4041-ba9a-25706f60baa8",
    url: "https://48uir294af.ucarecd.net/c5a582da-9e83-4041-ba9a-25706f60baa8/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/casino_plinko_pyramid_1797534805206.jpg"
  },
  "casino_speed_baccarat_1797534847940.jpg": {
    uuid: "3ab5e9ce-2e23-440c-b6dc-d2726792b9b6",
    url: "https://48uir294af.ucarecd.net/3ab5e9ce-2e23-440c-b6dc-d2726792b9b6/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/casino_speed_baccarat_1797534847940.jpg"
  },
  "casino_starburst_gems_1797534809896.jpg": {
    uuid: "2e794579-84bf-4b68-9084-af8306a36100",
    url: "https://48uir294af.ucarecd.net/2e794579-84bf-4b68-9084-af8306a36100/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/casino_starburst_gems_1797534809896.jpg"
  },
  "casino_sugar_rush_1797534807922.jpg": {
    uuid: "0bd60d82-390f-4526-93a4-0abe3c35eb4f",
    url: "https://48uir294af.ucarecd.net/0bd60d82-390f-4526-93a4-0abe3c35eb4f/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/casino_sugar_rush_1797534807922.jpg"
  },
  "casino_super_hot_777_1797534809826.jpg": {
    uuid: "4fc331ab-dcd8-47fe-86a2-60fd0ad25b4c",
    url: "https://48uir294af.ucarecd.net/4fc331ab-dcd8-47fe-86a2-60fd0ad25b4c/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/casino_super_hot_777_1797534809826.jpg"
  },
  "casino_turbo_dice_1797534807540.jpg": {
    uuid: "3250f8e3-72c2-45e4-ade6-4971d43f3045",
    url: "https://48uir294af.ucarecd.net/3250f8e3-72c2-45e4-ade6-4971d43f3045/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/casino_turbo_dice_1797534807540.jpg"
  },
  "casino_turbo_league_1797534850523.jpg": {
    uuid: "e169f2ee-22d1-4cba-82c3-c76847b08e4a",
    url: "https://48uir294af.ucarecd.net/e169f2ee-22d1-4cba-82c3-c76847b08e4a/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/casino_turbo_league_1797534850523.jpg"
  },
  "casino_vip_blackjack_1797534848414.jpg": {
    uuid: "242a4806-55fa-4eb5-a11e-4119915c5fb1",
    url: "https://48uir294af.ucarecd.net/242a4806-55fa-4eb5-a11e-4119915c5fb1/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/casino_vip_blackjack_1797534848414.jpg"
  },
  "casino_virtual_league_1797534848166.jpg": {
    uuid: "5b28495a-3f5d-4876-b4d9-de660f83381d",
    url: "https://48uir294af.ucarecd.net/5b28495a-3f5d-4876-b4d9-de660f83381d/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/casino_virtual_league_1797534848166.jpg"
  },
  "casino_virtual_worldcup_1797534848771.jpg": {
    uuid: "45d7182b-c377-446e-99f5-392dc207dac5",
    url: "https://48uir294af.ucarecd.net/45d7182b-c377-446e-99f5-392dc207dac5/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/casino_virtual_worldcup_1797534848771.jpg"
  },
  "casino_wolf_gold_1797534809009.jpg": {
    uuid: "15857197-e2f6-4dfb-9890-2d713c13570f",
    url: "https://48uir294af.ucarecd.net/15857197-e2f6-4dfb-9890-2d713c13570f/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/casino_wolf_gold_1797534809009.jpg"
  },
  "game_aviator_plane_1797438525048.jpg": {
    uuid: "58905b59-f4d6-470e-b695-3661bf8056b6",
    url: "https://48uir294af.ucarecd.net/58905b59-f4d6-470e-b695-3661bf8056b6/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/game_aviator_plane_1797438525048.jpg"
  },
  "game_big_bass_1797438527394.jpg": {
    uuid: "12a426b9-5959-477e-a992-6f5acf74a660",
    url: "https://48uir294af.ucarecd.net/12a426b9-5959-477e-a992-6f5acf74a660/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/game_big_bass_1797438527394.jpg"
  },
  "game_gates_olympus_1797438525941.jpg": {
    uuid: "fbe5a8a8-c718-4aa8-9b0d-c969544196d7",
    url: "https://48uir294af.ucarecd.net/fbe5a8a8-c718-4aa8-9b0d-c969544196d7/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/game_gates_olympus_1797438525941.jpg"
  },
  "game_jetx_space_1797438528243.jpg": {
    uuid: "a4dd948d-2081-4631-878b-595dc59c42a6",
    url: "https://48uir294af.ucarecd.net/a4dd948d-2081-4631-878b-595dc59c42a6/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/game_jetx_space_1797438528243.jpg"
  },
  "game_roulette_blackjack_1797438530376.jpg": {
    uuid: "ab6790fc-0fb4-4be7-9c1c-f7c80674540d",
    url: "https://48uir294af.ucarecd.net/ab6790fc-0fb4-4be7-9c1c-f7c80674540d/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/game_roulette_blackjack_1797438530376.jpg"
  },
  "game_sweet_bonanza_1797438525225.jpg": {
    uuid: "7778de2a-d465-46d5-87be-6f2724a9e732",
    url: "https://48uir294af.ucarecd.net/7778de2a-d465-46d5-87be-6f2724a9e732/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/game_sweet_bonanza_1797438525225.jpg"
  },
  "gates_olympus_throne_1797762731362.jpg": {
    uuid: "fd1da773-97c5-4793-b10a-1bbd8a79c606",
    url: "https://48uir294af.ucarecd.net/fd1da773-97c5-4793-b10a-1bbd8a79c606/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/gates_olympus_throne_1797762731362.jpg"
  },
  "jetx_smartsoft_stage_1797762730120.jpg": {
    uuid: "f7204c74-1571-4236-aea7-e31758d8feef",
    url: "https://48uir294af.ucarecd.net/f7204c74-1571-4236-aea7-e31758d8feef/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/jetx_smartsoft_stage_1797762730120.jpg"
  },
  "realistic_balloon_stadium_1797449869000.jpg": {
    uuid: "7a2d51b5-1f54-4626-a1d6-5c86e498a9c6",
    url: "https://48uir294af.ucarecd.net/7a2d51b5-1f54-4626-a1d6-5c86e498a9c6/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/realistic_balloon_stadium_1797449869000.jpg"
  },
  "realistic_fighter_jet_1797449867634.jpg": {
    uuid: "280f97af-ec53-4889-bd16-2c6f314bc310",
    url: "https://48uir294af.ucarecd.net/280f97af-ec53-4889-bd16-2c6f314bc310/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/realistic_fighter_jet_1797449867634.jpg"
  },
  "realistic_fruits_reels_1797449868539.jpg": {
    uuid: "e0a67254-0e33-4892-9907-63d97148ea84",
    url: "https://48uir294af.ucarecd.net/e0a67254-0e33-4892-9907-63d97148ea84/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/realistic_fruits_reels_1797449868539.jpg"
  },
  "realistic_helicopter_cricket_1797449869078.jpg": {
    uuid: "4fba585d-11b7-4adb-980a-297e6e98370c",
    url: "https://48uir294af.ucarecd.net/4fba585d-11b7-4adb-980a-297e6e98370c/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/realistic_helicopter_cricket_1797449869078.jpg"
  },
  "realistic_mines_plinko_1797449870819.jpg": {
    uuid: "55a8ae59-56e8-431b-bf29-c60ae03be4fa",
    url: "https://48uir294af.ucarecd.net/55a8ae59-56e8-431b-bf29-c60ae03be4fa/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/realistic_mines_plinko_1797449870819.jpg"
  },
  "realistic_spaceman_orbit_1797449869972.jpg": {
    uuid: "86c8f9f5-a6fd-4984-851f-b39ae87ce536",
    url: "https://48uir294af.ucarecd.net/86c8f9f5-a6fd-4984-851f-b39ae87ce536/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/realistic_spaceman_orbit_1797449869972.jpg"
  },
  "roulette_vip_studio_1797762734144.jpg": {
    uuid: "58722365-775f-4d74-97a8-b00d97ad49fd",
    url: "https://48uir294af.ucarecd.net/58722365-775f-4d74-97a8-b00d97ad49fd/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/roulette_vip_studio_1797762734144.jpg"
  },
  "slide_avionix_interceptor_1797796340193.jpg": {
    uuid: "5c4ca018-52b4-43a8-b48c-e4ee98c2dfa8",
    url: "https://48uir294af.ucarecd.net/5c4ca018-52b4-43a8-b48c-e4ee98c2dfa8/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/slide_avionix_interceptor_1797796340193.jpg"
  },
  "slide_jetx_supersonic_1797796337645.jpg": {
    uuid: "9f511346-d164-4eac-9359-677a0db163ee",
    url: "https://48uir294af.ucarecd.net/9f511346-d164-4eac-9359-677a0db163ee/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/slide_jetx_supersonic_1797796337645.jpg"
  },
  "slide_spaceman_orbit_1797796340331.jpg": {
    uuid: "785ab7d5-772c-4daf-aa76-3731271d450c",
    url: "https://48uir294af.ucarecd.net/785ab7d5-772c-4daf-aa76-3731271d450c/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/slide_spaceman_orbit_1797796340331.jpg"
  },
  "slide_vip_jackpot_support_1797796340263.jpg": {
    uuid: "ac4a20ae-6bb5-4e45-8e48-6fff3988a461",
    url: "https://48uir294af.ucarecd.net/ac4a20ae-6bb5-4e45-8e48-6fff3988a461/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/slide_vip_jackpot_support_1797796340263.jpg"
  },
  "slide_virtual_football_3d_1797796340366.jpg": {
    uuid: "239e9c05-b16d-45ff-a7e2-c38ae4c98baf",
    url: "https://48uir294af.ucarecd.net/239e9c05-b16d-45ff-a7e2-c38ae4c98baf/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/slide_virtual_football_3d_1797796340366.jpg"
  },
  "spaceman_orbit_stage_1797762732560.jpg": {
    uuid: "7e466296-3a3b-4db3-a9ae-430a45b48e62",
    url: "https://48uir294af.ucarecd.net/7e466296-3a3b-4db3-a9ae-430a45b48e62/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/spaceman_orbit_stage_1797762732560.jpg"
  },
  "sweet_bonanza_realm_1797762731755.jpg": {
    uuid: "d79ea8aa-c426-4d86-b84a-758381587e74",
    url: "https://48uir294af.ucarecd.net/d79ea8aa-c426-4d86-b84a-758381587e74/-/format/auto/-/quality/smart/",
    localUrl: "/images/ai/sweet_bonanza_realm_1797762731755.jpg"
  }
};

// src/utils/aiImageResolver.ts
var CDN_MAP = aiImageCdnMap_default;
function extractFilename(input) {
  const clean = String(input || "").trim().split("?")[0];
  const parts = clean.split("/");
  return parts[parts.length - 1] || "";
}
function resolveAiImage(pathOrFilename) {
  const raw = String(pathOrFilename || "").trim();
  if (!raw) return raw;
  if (/^https?:\/\//i.test(raw)) return raw;
  const filename = extractFilename(raw);
  const entry = CDN_MAP[filename];
  if (entry?.url) return entry.url;
  if (entry?.localUrl) return entry.localUrl;
  return filename ? `/images/ai/${filename}` : raw;
}

// src/data/sportsbookData.ts
var ASSETS = {
  coverAviator: resolveAiImage("aviator_spribe_hero_1797762729836.jpg"),
  coverJetxSpace: resolveAiImage("game_jetx_space_1797438528243.jpg"),
  coverSweetBonanza: resolveAiImage("sweet_bonanza_realm_1797762731755.jpg"),
  coverGatesOlympus: resolveAiImage("gates_olympus_throne_1797762731362.jpg"),
  coverBigBass: resolveAiImage("game_big_bass_1797438527394.jpg"),
  coverRouletteBlackjack: resolveAiImage("roulette_vip_studio_1797762734144.jpg"),
  realisticFruits: resolveAiImage("realistic_fruits_reels_1797449868539.jpg"),
  stageSpaceman: resolveAiImage("spaceman_orbit_stage_1797762732560.jpg"),
  stageBalloon: resolveAiImage("realistic_balloon_stadium_1797449869000.jpg"),
  stageHelicopter: resolveAiImage("realistic_helicopter_cricket_1797449869078.jpg"),
  stageFighterJet: resolveAiImage("jetx_smartsoft_stage_1797762730120.jpg"),
  realisticMinesPlinko: resolveAiImage("realistic_mines_plinko_1797449870819.jpg"),
  coverAvionix: resolveAiImage("casino_avionix_jet_1797534787900.jpg"),
  coverAviatrix: resolveAiImage("casino_aviatrix_plane_1797534790441.jpg"),
  coverPepeta: resolveAiImage("casino_pepeta_rocket_1797534787439.jpg"),
  coverBazooka: resolveAiImage("casino_bazooka_missile_1797534790480.jpg"),
  coverFootballX: resolveAiImage("casino_footballx_match_1797534789865.jpg"),
  coverCricketX: resolveAiImage("casino_cricketx_sixer_1797534790204.jpg"),
  coverAviaRush: resolveAiImage("casino_aviarush_bluejet_1797534790708.jpg"),
  coverAero: resolveAiImage("casino_aero_biplane_1797534805310.jpg"),
  coverPlinko: resolveAiImage("casino_plinko_pyramid_1797534805206.jpg"),
  coverMegaWheel: resolveAiImage("casino_mega_wheel_1797534806400.jpg"),
  coverTurboDice: resolveAiImage("casino_turbo_dice_1797534807540.jpg"),
  coverLimbo: resolveAiImage("casino_limbo_laser_1797534807741.jpg"),
  coverSugarRush: resolveAiImage("casino_sugar_rush_1797534807922.jpg"),
  coverSuperHot: resolveAiImage("casino_super_hot_777_1797534809826.jpg"),
  coverWolfGold: resolveAiImage("casino_wolf_gold_1797534809009.jpg"),
  coverBookOfDead: resolveAiImage("casino_book_of_dead_1797534809976.jpg"),
  coverStarburst: resolveAiImage("casino_starburst_gems_1797534809896.jpg"),
  coverBuffaloKing: resolveAiImage("casino_buffalo_king_1797534846581.jpg"),
  coverLightningRoulette: resolveAiImage("casino_lightning_roulette_1797534846518.jpg"),
  coverVipBlackjack: resolveAiImage("casino_vip_blackjack_1797534848414.jpg"),
  coverSpeedBaccarat: resolveAiImage("casino_speed_baccarat_1797534847940.jpg"),
  coverDragonTiger: resolveAiImage("casino_dragon_tiger_1797534847643.jpg"),
  coverVirtualLeague: resolveAiImage("casino_virtual_league_1797534848166.jpg"),
  coverVirtualWorldCup: resolveAiImage("casino_virtual_worldcup_1797534848771.jpg"),
  coverTurboLeague: resolveAiImage("casino_turbo_league_1797534850523.jpg"),
  coverPickABox: resolveAiImage("casino_pick_a_box_1797534849252.jpg")
};
var SPORTS_CATEGORIES = [
  { id: "all", label: "All Sports", count: 0 },
  { id: "football", label: "Soccer", count: 0 },
  { id: "hockey", label: "Ice Hockey", count: 0 },
  { id: "basketball", label: "Basketball", count: 0 },
  { id: "handball", label: "Handball", count: 0 },
  { id: "esoccer", label: "eSoccer", count: 0 },
  { id: "cricket", label: "Cricket", count: 0 },
  { id: "tennis", label: "Tennis", count: 0 },
  { id: "table_tennis", label: "Table Tennis", count: 0 },
  { id: "rugby", label: "Rugby", count: 0 },
  { id: "baseball", label: "Baseball", count: 0 },
  { id: "american_football", label: "Am. Football", count: 0 },
  { id: "volleyball", label: "Volleyball", count: 0 },
  { id: "mma", label: "MMA / UFC", count: 0 }
];
var POPULAR_LEAGUES = [
  { name: "Premier League", country: "England", sport: "football" },
  { name: "FKF Premier League", country: "Kenya", sport: "football" },
  { name: "Champions League", country: "Europe", sport: "football" },
  { name: "La Liga", country: "Spain", sport: "football" },
  { name: "Serie A", country: "Italy", sport: "football" },
  { name: "NBA", country: "USA", sport: "basketball" },
  { name: "ATP Tour", country: "International", sport: "tennis" },
  { name: "United Rugby Championship", country: "Europe", sport: "rugby" },
  { name: "NHL", country: "USA / Canada", sport: "hockey" },
  { name: "NFL", country: "USA", sport: "american_football" },
  { name: "MLB", country: "USA", sport: "baseball" },
  { name: "UFC", country: "International", sport: "mma" },
  { name: "International Cricket", country: "International", sport: "cricket" }
];
function buildMatchMarkets(id, o1, ox, o2, dc1x, dc12, dcx2, over25, under25, gg, ng) {
  return {
    "1X2": [
      { id: `${id}-1`, label: "Home Win (1)", shortLabel: "1", odds: o1, market: "1X2" },
      { id: `${id}-X`, label: "Draw (X)", shortLabel: "X", odds: ox, market: "1X2" },
      { id: `${id}-2`, label: "Away Win (2)", shortLabel: "2", odds: o2, market: "1X2" }
    ],
    DC: [
      { id: `${id}-1X`, label: "Home or Draw (1X)", shortLabel: "1X", odds: dc1x, market: "DC" },
      { id: `${id}-12`, label: "Home or Away (12)", shortLabel: "12", odds: dc12, market: "DC" },
      { id: `${id}-X2`, label: "Draw or Away (X2)", shortLabel: "X2", odds: dcx2, market: "DC" }
    ],
    OU25: [
      { id: `${id}-O25`, label: "Over 2.5 Goals", shortLabel: "Ov 2.5", odds: over25, market: "OU25" },
      { id: `${id}-U25`, label: "Under 2.5 Goals", shortLabel: "Un 2.5", odds: under25, market: "OU25" }
    ],
    BTTS: [
      { id: `${id}-GG`, label: "Both Teams Score (GG)", shortLabel: "GG", odds: gg, market: "BTTS" },
      { id: `${id}-NG`, label: "No Goal-Goal (NG)", shortLabel: "NG", odds: ng, market: "BTTS" }
    ]
  };
}
var INITIAL_MATCHES = [
  {
    id: "m-virt-1",
    sport: "virtuals",
    league: "Swari Virtual League",
    country: "Instant",
    homeTeam: "Nairobi Stars V",
    awayTeam: "Mombasa United V",
    kickoff: "Starts 02:14",
    isLive: false,
    marketCount: 24,
    markets: buildMatchMarkets("m-virt-1", 1.95, 3.3, 3.85, 1.24, 1.3, 1.76, 1.85, 1.9, 1.76, 1.98)
  }
];
function makeJackpotPoolFixtures(rows) {
  const base = /* @__PURE__ */ new Date();
  base.setMinutes(0, 0, 0);
  const baseMs = base.getTime();
  return rows.map((r) => {
    const startTimeMs = baseMs + r.offsetHours * 36e5;
    const endTimeMs = startTimeMs + 115 * 6e4;
    const fmt = (ms) => {
      const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Africa/Nairobi",
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
      }).formatToParts(new Date(ms));
      const get = (t) => parts.find((p) => p.type === t)?.value || "00";
      return `${get("day")}/${get("month")}, ${get("hour")}:${get("minute")}`;
    };
    const startTimeLabel = fmt(startTimeMs);
    const endTimeLabel = fmt(endTimeMs);
    return {
      id: r.id,
      order: r.order,
      league: r.league,
      homeTeam: r.homeTeam,
      awayTeam: r.awayTeam,
      kickoff: startTimeLabel,
      startTimeMs,
      endTimeMs,
      startTimeLabel,
      endTimeLabel,
      odds: r.odds
    };
  });
}
var MEGA_JP_FIXTURES = makeJackpotPoolFixtures([
  { id: "jpm-1", order: 1, league: "Premier League", homeTeam: "Aston Villa", awayTeam: "West Ham", offsetHours: 4, odds: { "1": 1.85, X: 3.65, "2": 4.1 } },
  { id: "jpm-2", order: 2, league: "Premier League", homeTeam: "Brighton", awayTeam: "Fulham", offsetHours: 4, odds: { "1": 2.05, X: 3.45, "2": 3.55 } },
  { id: "jpm-3", order: 3, league: "La Liga", homeTeam: "Sevilla", awayTeam: "Real Sociedad", offsetHours: 6, odds: { "1": 2.45, X: 3.2, "2": 2.95 } },
  { id: "jpm-4", order: 4, league: "Serie A", homeTeam: "Roma", awayTeam: "Lazio", offsetHours: 7, odds: { "1": 2.35, X: 3.15, "2": 3.1 } },
  { id: "jpm-5", order: 5, league: "FKF Premier League", homeTeam: "Bandari", awayTeam: "KCB FC", offsetHours: 8, odds: { "1": 2.15, X: 3, "2": 3.45 } },
  { id: "jpm-6", order: 6, league: "Bundesliga", homeTeam: "RB Leipzig", awayTeam: "Leverkusen", offsetHours: 10, odds: { "1": 2.6, X: 3.5, "2": 2.55 } },
  { id: "jpm-7", order: 7, league: "Ligue 1", homeTeam: "Lyon", awayTeam: "Marseille", offsetHours: 12, odds: { "1": 2.4, X: 3.35, "2": 2.85 } },
  { id: "jpm-8", order: 8, league: "Premier League", homeTeam: "Everton", awayTeam: "Brentford", offsetHours: 22, odds: { "1": 2.3, X: 3.3, "2": 3.1 } },
  { id: "jpm-9", order: 9, league: "Championship", homeTeam: "Leeds United", awayTeam: "Norwich", offsetHours: 22, odds: { "1": 1.75, X: 3.6, "2": 4.65 } },
  { id: "jpm-10", order: 10, league: "Serie A", homeTeam: "Napoli", awayTeam: "Atalanta", offsetHours: 24, odds: { "1": 2.2, X: 3.4, "2": 3.2 } },
  { id: "jpm-11", order: 11, league: "La Liga", homeTeam: "Athletic Bilbao", awayTeam: "Villarreal", offsetHours: 26, odds: { "1": 2.1, X: 3.45, "2": 3.4 } },
  { id: "jpm-12", order: 12, league: "FKF Premier League", homeTeam: "Shabana", awayTeam: "Kakamega Homeboyz", offsetHours: 27, odds: { "1": 2.5, X: 2.95, "2": 2.85 } },
  { id: "jpm-13", order: 13, league: "Premier League", homeTeam: "Manchester Utd", awayTeam: "Wolves", offsetHours: 28, odds: { "1": 1.72, X: 3.85, "2": 4.5 } }
]);
var DAILY_JP_FIXTURES = makeJackpotPoolFixtures([
  { id: "jpd-1", order: 1, league: "Champions League", homeTeam: "Benfica", awayTeam: "Ajax", offsetHours: 2, odds: { "1": 1.95, X: 3.55, "2": 3.7 } },
  { id: "jpd-2", order: 2, league: "Champions League", homeTeam: "AC Milan", awayTeam: "Porto", offsetHours: 3, odds: { "1": 1.82, X: 3.6, "2": 4.3 } },
  { id: "jpd-3", order: 3, league: "Europa League", homeTeam: "Fenerbahce", awayTeam: "Rangers", offsetHours: 3, odds: { "1": 1.78, X: 3.65, "2": 4.4 } },
  { id: "jpd-4", order: 4, league: "Championship", homeTeam: "Burnley", awayTeam: "Sunderland", offsetHours: 4, odds: { "1": 2.15, X: 3.25, "2": 3.4 } },
  { id: "jpd-5", order: 5, league: "Primeira Liga", homeTeam: "Sporting CP", awayTeam: "Braga", offsetHours: 5, odds: { "1": 1.62, X: 3.9, "2": 5.2 } },
  { id: "jpd-6", order: 6, league: "Eredivisie", homeTeam: "PSV", awayTeam: "Feyenoord", offsetHours: 5, odds: { "1": 1.9, X: 3.75, "2": 3.65 } },
  { id: "jpd-7", order: 7, league: "Super Lig", homeTeam: "Galatasaray", awayTeam: "Besiktas", offsetHours: 6, odds: { "1": 1.75, X: 3.8, "2": 4.35 } },
  { id: "jpd-8", order: 8, league: "Serie B", homeTeam: "Palermo", awayTeam: "Bari", offsetHours: 7, odds: { "1": 2.25, X: 3.1, "2": 3.25 } },
  { id: "jpd-9", order: 9, league: "La Liga 2", homeTeam: "Levante", awayTeam: "Eibar", offsetHours: 8, odds: { "1": 2.2, X: 3.15, "2": 3.3 } }
]);
var JACKPOT_POOLS = [
  {
    id: "jp-mega",
    title: "SwariBet Mega Jackpot",
    prizeAmount: 5e7,
    stakePerTicket: 99,
    closesAt: `${MEGA_JP_FIXTURES[0].startTimeLabel} EAT`,
    closesAtMs: MEGA_JP_FIXTURES[0].startTimeMs,
    finishTimeMs: MEGA_JP_FIXTURES[MEGA_JP_FIXTURES.length - 1].endTimeMs,
    finishTimeLabel: `${MEGA_JP_FIXTURES[MEGA_JP_FIXTURES.length - 1].endTimeLabel} EAT`,
    bonusesNote: "Settles after the final 13th fixture finishes",
    fixtures: MEGA_JP_FIXTURES
  },
  {
    id: "jp-daily",
    title: "SwariBet Daily Jackpot",
    prizeAmount: 25e5,
    stakePerTicket: 50,
    closesAt: `${DAILY_JP_FIXTURES[0].startTimeLabel} EAT`,
    closesAtMs: DAILY_JP_FIXTURES[0].startTimeMs,
    finishTimeMs: DAILY_JP_FIXTURES[DAILY_JP_FIXTURES.length - 1].endTimeMs,
    finishTimeLabel: `${DAILY_JP_FIXTURES[DAILY_JP_FIXTURES.length - 1].endTimeLabel} EAT`,
    bonusesNote: "Settles after all 9 daily fixtures finish",
    fixtures: DAILY_JP_FIXTURES
  }
];
var CASINO_GAMES = [
  // ========================
  // CRASH GAMES
  // ========================
  {
    id: "aviator",
    slug: "aviator",
    title: "Aviator",
    provider: "Spribe",
    providerSlug: "spribe",
    playPath: "/casino/play/spribe/aviator",
    category: "crash",
    engine: "crash",
    rtp: "97.0%",
    minBet: 10,
    maxMultiplier: "10,000x",
    accentColor: "#E11D48",
    tagline: "Flagship social crash plane with dual bets & instant M-Pesa cashout",
    imageUrl: ASSETS.coverAviator,
    featured: true,
    isFlagshipAviator: true,
    themeKey: "plane"
  },
  {
    id: "jetx",
    slug: "jetx",
    title: "JetX",
    provider: "SmartSoft",
    providerSlug: "smartsoft",
    playPath: "/casino/play/smartsoft/jetx",
    category: "crash",
    engine: "crash",
    rtp: "97.0%",
    minBet: 10,
    maxMultiplier: "25,000x",
    accentColor: "#F59E0B",
    tagline: "Supersonic arcade space shuttle with dual bets & auto-collect",
    imageUrl: ASSETS.stageFighterJet,
    featured: true,
    themeKey: "jet"
  },
  {
    id: "spaceman",
    slug: "spaceman",
    title: "Spaceman",
    provider: "Pragmatic Play",
    providerSlug: "pragmatic",
    playPath: "/casino/play/pragmatic/spaceman",
    category: "crash",
    engine: "crash",
    rtp: "96.5%",
    minBet: 10,
    maxMultiplier: "5,000x",
    accentColor: "#8B5CF6",
    tagline: "Interstellar astronaut multiplier flight with 50% & full cashout",
    imageUrl: ASSETS.stageSpaceman,
    featured: true,
    themeKey: "space"
  },
  {
    id: "avionix-1",
    slug: "1",
    title: "Avionix",
    provider: "Avionix",
    providerSlug: "avionix",
    playPath: "/casino/play/avionix/1",
    category: "crash",
    engine: "crash",
    rtp: "97.2%",
    minBet: 10,
    maxMultiplier: "10,000x",
    accentColor: "#10B981",
    tagline: "High-altitude stealth wing multiplier with instant KES payouts",
    imageUrl: ASSETS.coverAvionix,
    featured: true,
    themeKey: "plane"
  },
  {
    id: "jetx3",
    slug: "jetx3",
    title: "JetX 3",
    provider: "SmartSoft",
    providerSlug: "smartsoft",
    playPath: "/casino/play/smartsoft/jetx3",
    category: "crash",
    engine: "crash",
    rtp: "97.0%",
    minBet: 10,
    maxMultiplier: "10,000x",
    accentColor: "#F97316",
    tagline: "Three parallel spacejets climbing through orbit every round",
    imageUrl: ASSETS.coverJetxSpace,
    themeKey: "jet"
  },
  {
    id: "aviatrix",
    slug: "aviatrix",
    title: "Aviatrix",
    provider: "Aviatrix",
    providerSlug: "aviatrix",
    playPath: "/casino/play/aviatrix/aviatrix",
    category: "crash",
    engine: "crash",
    rtp: "97.0%",
    minBet: 10,
    maxMultiplier: "10,000x",
    accentColor: "#06B6D4",
    tagline: "Custom aircraft flight curve with roaring jet climb",
    imageUrl: ASSETS.coverAviatrix,
    themeKey: "plane"
  },
  {
    id: "pepeta",
    slug: "pepeta",
    title: "Pepeta",
    provider: "Pascal",
    providerSlug: "pascal",
    playPath: "/casino/play/pascal/pepeta",
    category: "crash",
    engine: "crash",
    rtp: "96.5%",
    minBet: 10,
    maxMultiplier: "5,000x",
    accentColor: "#10B981",
    tagline: "Kenyan fan-favorite emerald turbo crash climb",
    imageUrl: ASSETS.coverPepeta,
    themeKey: "rocket"
  },
  {
    id: "bazooka",
    slug: "bazooka",
    title: "Bazooka",
    provider: "SmartSoft",
    providerSlug: "smartsoft",
    playPath: "/casino/play/smartsoft/bazooka",
    category: "crash",
    engine: "crash",
    rtp: "96.8%",
    minBet: 10,
    maxMultiplier: "5,000x",
    accentColor: "#EF4444",
    tagline: "Rapid ballistic multiplier burst with instant cash out",
    imageUrl: ASSETS.coverBazooka,
    themeKey: "rocket"
  },
  {
    id: "footballx",
    slug: "footballx",
    title: "Football X",
    provider: "SmartSoft",
    providerSlug: "smartsoft",
    playPath: "/casino/play/smartsoft/footballx",
    category: "crash",
    engine: "crash",
    rtp: "96.5%",
    minBet: 20,
    maxMultiplier: "100x",
    accentColor: "#16A34A",
    tagline: "Juggle the match ball & collect before the referee whistle",
    imageUrl: ASSETS.coverFootballX,
    themeKey: "football"
  },
  {
    id: "balloon",
    slug: "balloon",
    title: "Balloon",
    provider: "SmartSoft",
    providerSlug: "smartsoft",
    playPath: "/casino/play/smartsoft/balloon",
    category: "crash",
    engine: "crash",
    rtp: "96.0%",
    minBet: 10,
    maxMultiplier: "10,000x",
    accentColor: "#D97706",
    tagline: "Inflate the golden balloon and cash out before it pops",
    imageUrl: ASSETS.stageBalloon,
    themeKey: "balloon"
  },
  {
    id: "helicopterx",
    slug: "helicopterx",
    title: "Helicopter X",
    provider: "SmartSoft",
    providerSlug: "smartsoft",
    playPath: "/casino/play/smartsoft/helicopterx",
    category: "crash",
    engine: "crash",
    rtp: "96.5%",
    minBet: 10,
    maxMultiplier: "10,000x",
    accentColor: "#14B8A6",
    tagline: "Rotor climb through city skyline with diamond boosts",
    imageUrl: ASSETS.stageHelicopter,
    themeKey: "helicopter"
  },
  {
    id: "cricketx",
    slug: "cricketx",
    title: "Cricket X",
    provider: "SmartSoft",
    providerSlug: "smartsoft",
    playPath: "/casino/play/smartsoft/cricketx",
    category: "crash",
    engine: "crash",
    rtp: "96.7%",
    minBet: 10,
    maxMultiplier: "25,000x",
    accentColor: "#22C55E",
    tagline: "Six-hit trajectory crash multiplier for cricket fans",
    imageUrl: ASSETS.coverCricketX,
    themeKey: "cricket"
  },
  {
    id: "aviarush",
    slug: "aviarush",
    title: "AviaRush",
    provider: "Pascal",
    providerSlug: "pascal",
    playPath: "/casino/play/pascal/aviarush",
    category: "crash",
    engine: "crash",
    rtp: "96.6%",
    minBet: 10,
    maxMultiplier: "10,000x",
    accentColor: "#3B82F6",
    tagline: "Fast-cycle turbo aviation climb with instant payouts",
    imageUrl: ASSETS.coverAviaRush,
    themeKey: "plane"
  },
  {
    id: "aero",
    slug: "aero",
    title: "Aero",
    provider: "Turbo Games",
    providerSlug: "turbo",
    playPath: "/casino/play/turbo/aero",
    category: "crash",
    engine: "crash",
    rtp: "96.0%",
    minBet: 10,
    maxMultiplier: "100,000x",
    accentColor: "#6366F1",
    tagline: "Minimalist biplane flight with crisp climb physics",
    imageUrl: ASSETS.coverAero,
    themeKey: "plane"
  },
  // ========================
  // INSTANT ARCADE GAMES
  // ========================
  {
    id: "mines",
    slug: "mines",
    title: "Mines",
    provider: "Spribe",
    providerSlug: "spribe",
    playPath: "/casino/play/spribe/mines",
    category: "instant",
    engine: "mines",
    rtp: "97.0%",
    minBet: 10,
    maxMultiplier: "5,000x",
    accentColor: "#10B981",
    tagline: "Uncover glowing diamonds on a 5x5 grid while dodging hidden mines",
    imageUrl: ASSETS.realisticMinesPlinko,
    featured: true,
    themeKey: "mines"
  },
  {
    id: "plinko",
    slug: "plinko",
    title: "Plinko",
    provider: "Spribe",
    providerSlug: "spribe",
    playPath: "/casino/play/spribe/plinko",
    category: "instant",
    engine: "plinko",
    rtp: "97.0%",
    minBet: 10,
    maxMultiplier: "555x",
    accentColor: "#EC4899",
    tagline: "Drop balls down the 12-row peg pyramid into high-multiplier pockets",
    imageUrl: ASSETS.coverPlinko,
    featured: true,
    themeKey: "plinko"
  },
  {
    id: "mega-wheel",
    slug: "mega-wheel",
    title: "Mega Wheel",
    provider: "Pragmatic Play",
    providerSlug: "pragmatic",
    playPath: "/casino/play/pragmatic/mega-wheel",
    category: "instant",
    engine: "wheel",
    rtp: "96.5%",
    minBet: 20,
    maxMultiplier: "40x",
    accentColor: "#F59E0B",
    tagline: "Live-style prize wheel with boosted 40x golden multiplier wedges",
    imageUrl: ASSETS.coverMegaWheel,
    featured: true,
    themeKey: "wheel"
  },
  {
    id: "dice",
    slug: "dice",
    title: "Turbo Dice",
    provider: "Spribe",
    providerSlug: "spribe",
    playPath: "/casino/play/spribe/dice",
    category: "instant",
    engine: "dice",
    rtp: "97.5%",
    minBet: 10,
    maxMultiplier: "49.5x",
    accentColor: "#0EA5E9",
    tagline: "Set your own win probability slider and roll Over or Under",
    imageUrl: ASSETS.coverTurboDice,
    themeKey: "dice"
  },
  {
    id: "limbo",
    slug: "limbo",
    title: "Limbo",
    provider: "Turbo Games",
    providerSlug: "turbo",
    playPath: "/casino/play/turbo/limbo",
    category: "instant",
    engine: "dice",
    rtp: "96.8%",
    minBet: 10,
    maxMultiplier: "1,000x",
    accentColor: "#A855F7",
    tagline: "Choose a target multiplier and strike instant wins in one tap",
    imageUrl: ASSETS.coverLimbo,
    themeKey: "limbo"
  },
  // ========================
  // ANIMATED VIDEO SLOTS
  // ========================
  {
    id: "sweet-bonanza",
    slug: "sweet-bonanza",
    title: "Sweet Bonanza",
    provider: "Pragmatic Play",
    providerSlug: "pragmatic",
    playPath: "/casino/play/pragmatic/sweet-bonanza",
    category: "slots",
    engine: "slot",
    rtp: "96.5%",
    minBet: 20,
    maxMultiplier: "2,100x",
    accentColor: "#EC4899",
    tagline: "Candy cluster reels with lollipop scatters & 100x sugar bombs",
    imageUrl: ASSETS.coverSweetBonanza,
    featured: true,
    themeKey: "bonanza"
  },
  {
    id: "gates-olympus",
    slug: "gates-of-olympus",
    title: "Gates of Olympus",
    provider: "Pragmatic Play",
    providerSlug: "pragmatic",
    playPath: "/casino/play/pragmatic/gates-of-olympus",
    category: "slots",
    engine: "slot",
    rtp: "96.5%",
    minBet: 20,
    maxMultiplier: "5,000x",
    accentColor: "#6366F1",
    tagline: "Zeus thunder orbs multiply your cascade wins up to 500x",
    imageUrl: ASSETS.coverGatesOlympus,
    featured: true,
    themeKey: "olympus"
  },
  {
    id: "big-bass-bonanza",
    slug: "big-bass-bonanza",
    title: "Big Bass Bonanza",
    provider: "Pragmatic Play",
    providerSlug: "pragmatic",
    playPath: "/casino/play/pragmatic/big-bass-bonanza",
    category: "slots",
    engine: "slot",
    rtp: "96.7%",
    minBet: 20,
    maxMultiplier: "2,100x",
    accentColor: "#0EA5E9",
    tagline: "Reel in golden trophy fish cash values with fisherman wilds",
    imageUrl: ASSETS.coverBigBass,
    featured: true,
    themeKey: "bass"
  },
  {
    id: "sugar-rush",
    slug: "sugar-rush",
    title: "Sugar Rush",
    provider: "Pragmatic Play",
    providerSlug: "pragmatic",
    playPath: "/casino/play/pragmatic/sugar-rush",
    category: "slots",
    engine: "slot",
    rtp: "96.5%",
    minBet: 20,
    maxMultiplier: "5,000x",
    accentColor: "#F472B6",
    tagline: "Gummy bears & multiplier jelly spots that double on consecutive hits",
    imageUrl: ASSETS.coverSugarRush,
    themeKey: "sugar"
  },
  {
    id: "hot-hot-fruit",
    slug: "hot-hot-fruit",
    title: "Hot Hot Fruit",
    provider: "Habanero",
    providerSlug: "habanero",
    playPath: "/casino/play/habanero/hot-hot-fruit",
    category: "slots",
    engine: "slot",
    rtp: "96.8%",
    minBet: 20,
    maxMultiplier: "2,500x",
    accentColor: "#F97316",
    tagline: "Neon arcade fruits with blazing 777 & double-symbol respins",
    imageUrl: ASSETS.realisticFruits,
    themeKey: "fruit"
  },
  {
    id: "20-super-hot",
    slug: "20-super-hot",
    title: "20 Super Hot",
    provider: "Amusnet",
    providerSlug: "amusnet",
    playPath: "/casino/play/amusnet/20-super-hot",
    category: "slots",
    engine: "slot",
    rtp: "95.8%",
    minBet: 20,
    maxMultiplier: "1,000x",
    accentColor: "#EF4444",
    tagline: "Classic 20-payline flaming 7s & golden star scatter jackpots",
    imageUrl: ASSETS.coverSuperHot,
    themeKey: "fire"
  },
  {
    id: "wolf-gold",
    slug: "wolf-gold",
    title: "Wolf Gold",
    provider: "Pragmatic Play",
    providerSlug: "pragmatic",
    playPath: "/casino/play/pragmatic/wolf-gold",
    category: "slots",
    engine: "slot",
    rtp: "96.0%",
    minBet: 20,
    maxMultiplier: "2,500x",
    accentColor: "#D97706",
    tagline: "Desert canyon wilds, full-moon respins & Mega Jackpot coins",
    imageUrl: ASSETS.coverWolfGold,
    themeKey: "wolf"
  },
  {
    id: "book-of-dead",
    slug: "book-of-dead",
    title: "Book of Dead",
    provider: "Play'n GO",
    providerSlug: "playngo",
    playPath: "/casino/play/playngo/book-of-dead",
    category: "slots",
    engine: "slot",
    rtp: "96.2%",
    minBet: 20,
    maxMultiplier: "5,000x",
    accentColor: "#EAB308",
    tagline: "Ancient Egyptian pharaoh tombs with expanding golden book symbols",
    imageUrl: ASSETS.coverBookOfDead,
    themeKey: "book"
  },
  {
    id: "starburst",
    slug: "starburst",
    title: "Starburst",
    provider: "NetEnt",
    providerSlug: "netent",
    playPath: "/casino/play/netent/starburst",
    category: "slots",
    engine: "slot",
    rtp: "96.1%",
    minBet: 20,
    maxMultiplier: "500x",
    accentColor: "#A855F7",
    tagline: "Arcade cosmic jewels with expanding rainbow Starburst wilds",
    imageUrl: ASSETS.coverStarburst,
    themeKey: "starburst"
  },
  {
    id: "buffalo-king",
    slug: "buffalo-king",
    title: "Buffalo King",
    provider: "Pragmatic Play",
    providerSlug: "pragmatic",
    playPath: "/casino/play/pragmatic/buffalo-king",
    category: "slots",
    engine: "slot",
    rtp: "96.1%",
    minBet: 20,
    maxMultiplier: "3,000x",
    accentColor: "#B45309",
    tagline: "Stampeding golden buffaloes, eagles & sunset canyon multipliers",
    imageUrl: ASSETS.coverBuffaloKing,
    themeKey: "buffalo"
  },
  // ========================
  // TABLE & LIVE-STYLE CASINO
  // ========================
  {
    id: "swari-roulette",
    slug: "swaribet-roulette",
    title: "SwariBet Roulette",
    provider: "Evolution",
    providerSlug: "evolution",
    playPath: "/casino/play/evolution/swaribet-roulette",
    category: "table",
    engine: "roulette",
    rtp: "97.3%",
    minBet: 20,
    maxMultiplier: "35x",
    accentColor: "#10B981",
    tagline: "European single-zero spinning wheel with Straight-Up & Outside bets",
    imageUrl: ASSETS.coverRouletteBlackjack,
    featured: true,
    themeKey: "european"
  },
  {
    id: "lightning-roulette",
    slug: "lightning-roulette",
    title: "Lightning Roulette",
    provider: "Evolution",
    providerSlug: "evolution",
    playPath: "/casino/play/evolution/lightning-roulette",
    category: "table",
    engine: "roulette",
    rtp: "97.3%",
    minBet: 20,
    maxMultiplier: "500x",
    accentColor: "#F59E0B",
    tagline: "Electrified roulette wheel striking up to 4 lucky numbers with 500x",
    imageUrl: ASSETS.coverLightningRoulette,
    featured: true,
    themeKey: "lightning"
  },
  {
    id: "blackjack-nairobi",
    slug: "nairobi-vip-blackjack",
    title: "Nairobi VIP Blackjack",
    provider: "Evolution",
    providerSlug: "evolution",
    playPath: "/casino/play/evolution/nairobi-vip-blackjack",
    category: "table",
    engine: "blackjack",
    rtp: "99.5%",
    minBet: 50,
    maxMultiplier: "2.5x",
    accentColor: "#0EA5E9",
    tagline: "Authentic Hit, Stand & Double Down 21 table with 3:2 Blackjack",
    imageUrl: ASSETS.coverVipBlackjack,
    featured: true,
    themeKey: "blackjack"
  },
  {
    id: "speed-baccarat",
    slug: "speed-baccarat",
    title: "Speed Baccarat",
    provider: "Evolution",
    providerSlug: "evolution",
    playPath: "/casino/play/evolution/speed-baccarat",
    category: "table",
    engine: "baccarat",
    rtp: "98.9%",
    minBet: 20,
    maxMultiplier: "8x",
    accentColor: "#E11D48",
    tagline: "Classic Player, Banker & Tie 9-point deal with natural 8/9 rules",
    imageUrl: ASSETS.coverSpeedBaccarat,
    themeKey: "baccarat"
  },
  {
    id: "dragon-tiger",
    slug: "dragon-tiger",
    title: "Dragon Tiger",
    provider: "Evolution",
    providerSlug: "evolution",
    playPath: "/casino/play/evolution/dragon-tiger",
    category: "table",
    engine: "baccarat",
    rtp: "96.3%",
    minBet: 20,
    maxMultiplier: "11x",
    accentColor: "#EF4444",
    tagline: "Rapid two-card high-card duel: back Dragon, Tiger, or Tie",
    imageUrl: ASSETS.coverDragonTiger,
    themeKey: "dragontiger"
  },
  // ========================
  // VIRTUAL SPORTS & MYSTERY
  // ========================
  {
    id: "virtual-league",
    slug: "virtual-league",
    title: "Virtual League",
    provider: "Kiron",
    providerSlug: "kiron",
    playPath: "/casino/play/kiron/virtual-league",
    category: "virtuals",
    engine: "virtual",
    rtp: "94.5%",
    minBet: 20,
    maxMultiplier: "12x",
    accentColor: "#16A34A",
    tagline: "Live animated virtual football matchday with 1X2 & O/U 2.5 markets",
    imageUrl: ASSETS.coverVirtualLeague,
    themeKey: "league"
  },
  {
    id: "virtual-world-cup",
    slug: "virtual-world-cup",
    title: "Virtual World Cup",
    provider: "Kiron",
    providerSlug: "kiron",
    playPath: "/casino/play/kiron/virtual-world-cup",
    category: "virtuals",
    engine: "virtual",
    rtp: "94.8%",
    minBet: 20,
    maxMultiplier: "15x",
    accentColor: "#EAB308",
    tagline: "International knockout fixtures with minute-by-minute goal feed",
    imageUrl: ASSETS.coverVirtualWorldCup,
    themeKey: "worldcup"
  },
  {
    id: "turbo-league",
    slug: "turbo-league",
    title: "Turbo League",
    provider: "Kiron",
    providerSlug: "kiron",
    playPath: "/casino/play/kiron/turbo-league",
    category: "virtuals",
    engine: "virtual",
    rtp: "95.0%",
    minBet: 20,
    maxMultiplier: "10x",
    accentColor: "#10B981",
    tagline: "Fast Kenyan virtual derby matches settling straight to your wallet",
    imageUrl: ASSETS.coverTurboLeague,
    themeKey: "turbo"
  },
  {
    id: "pick-a-box",
    slug: "pick-a-box",
    title: "Pick A Box",
    provider: "Pascal",
    providerSlug: "pascal",
    playPath: "/casino/play/pascal/pick-a-box",
    category: "virtuals",
    engine: "virtual",
    rtp: "96.0%",
    minBet: 20,
    maxMultiplier: "50x",
    accentColor: "#F59E0B",
    tagline: "Choose 1 of 5 mystery vaults to reveal instant KES multiplier prizes",
    imageUrl: ASSETS.coverPickABox,
    themeKey: "pickabox"
  }
];

// src/utils/phone.ts
var COUNTRY_OPTIONS = [
  { code: "KE", name: "Kenya", dialCode: "+254", currency: "KES", defaultNetwork: "mpesa_ke", phonePlaceholder: "0712345678, 0112345678, or +254712345678", flag: "\u{1F1F0}\u{1F1EA}" },
  { code: "UG", name: "Uganda", dialCode: "+256", currency: "UGX", defaultNetwork: "intl_card", phonePlaceholder: "+256771234567", flag: "\u{1F1FA}\u{1F1EC}" },
  { code: "TZ", name: "Tanzania", dialCode: "+255", currency: "TZS", defaultNetwork: "intl_card", phonePlaceholder: "+255712345678", flag: "\u{1F1F9}\u{1F1FF}" },
  { code: "RW", name: "Rwanda", dialCode: "+250", currency: "RWF", defaultNetwork: "intl_card", phonePlaceholder: "+250781234567", flag: "\u{1F1F7}\u{1F1FC}" },
  { code: "GH", name: "Ghana", dialCode: "+233", currency: "GHS", defaultNetwork: "intl_card", phonePlaceholder: "+233241234567", flag: "\u{1F1EC}\u{1F1ED}" },
  { code: "NG", name: "Nigeria", dialCode: "+234", currency: "NGN", defaultNetwork: "intl_card", phonePlaceholder: "+2348012345678", flag: "\u{1F1F3}\u{1F1EC}" },
  { code: "ZA", name: "South Africa", dialCode: "+27", currency: "ZAR", defaultNetwork: "intl_card", phonePlaceholder: "+27821234567", flag: "\u{1F1FF}\u{1F1E6}" },
  { code: "ZM", name: "Zambia", dialCode: "+260", currency: "ZMW", defaultNetwork: "intl_card", phonePlaceholder: "+260971234567", flag: "\u{1F1FF}\u{1F1F2}" },
  { code: "MW", name: "Malawi", dialCode: "+265", currency: "MWK", defaultNetwork: "intl_card", phonePlaceholder: "+265991234567", flag: "\u{1F1F2}\u{1F1FC}" },
  { code: "CD", name: "DR Congo", dialCode: "+243", currency: "CDF", defaultNetwork: "intl_card", phonePlaceholder: "+243811234567", flag: "\u{1F1E8}\u{1F1E9}" },
  { code: "ET", name: "Ethiopia", dialCode: "+251", currency: "ETB", defaultNetwork: "intl_card", phonePlaceholder: "+251911234567", flag: "\u{1F1EA}\u{1F1F9}" },
  { code: "CM", name: "Cameroon", dialCode: "+237", currency: "XAF", defaultNetwork: "intl_card", phonePlaceholder: "+237671234567", flag: "\u{1F1E8}\u{1F1F2}" },
  { code: "CI", name: "Cote d'Ivoire", dialCode: "+225", currency: "XOF", defaultNetwork: "intl_card", phonePlaceholder: "+225071234567", flag: "\u{1F1E8}\u{1F1EE}" },
  { code: "SN", name: "Senegal", dialCode: "+221", currency: "XOF", defaultNetwork: "intl_card", phonePlaceholder: "+221771234567", flag: "\u{1F1F8}\u{1F1F3}" },
  { code: "BW", name: "Botswana", dialCode: "+267", currency: "BWP", defaultNetwork: "intl_card", phonePlaceholder: "+26771123456", flag: "\u{1F1E7}\u{1F1FC}" },
  { code: "ZW", name: "Zimbabwe", dialCode: "+263", currency: "USD", defaultNetwork: "intl_card", phonePlaceholder: "+263771234567", flag: "\u{1F1FF}\u{1F1FC}" },
  { code: "GB", name: "United Kingdom", dialCode: "+44", currency: "GBP", defaultNetwork: "intl_card", phonePlaceholder: "+447911123456", flag: "\u{1F1EC}\u{1F1E7}" },
  { code: "US", name: "United States", dialCode: "+1", currency: "USD", defaultNetwork: "intl_card", phonePlaceholder: "+12025550123", flag: "\u{1F1FA}\u{1F1F8}" },
  { code: "IN", name: "India", dialCode: "+91", currency: "INR", defaultNetwork: "intl_card", phonePlaceholder: "+919812345678", flag: "\u{1F1EE}\u{1F1F3}" },
  { code: "AE", name: "United Arab Emirates", dialCode: "+971", currency: "AED", defaultNetwork: "intl_card", phonePlaceholder: "+971501234567", flag: "\u{1F1E6}\u{1F1EA}" },
  { code: "DE", name: "Germany", dialCode: "+49", currency: "EUR", defaultNetwork: "intl_card", phonePlaceholder: "+4915123456789", flag: "\u{1F1E9}\u{1F1EA}" },
  { code: "FR", name: "France", dialCode: "+33", currency: "EUR", defaultNetwork: "intl_card", phonePlaceholder: "+33612345678", flag: "\u{1F1EB}\u{1F1F7}" },
  { code: "GLOBAL", name: "Other Country (Global)", dialCode: "+", currency: "USD", defaultNetwork: "intl_card", phonePlaceholder: "+CountryCodeNumber", flag: "\u{1F30D}" }
];

// serverCasinoEngine.ts
import crypto from "crypto";
import fs from "fs";
import path from "path";
var WAIT_MS = 2200;
var CRASH_HOLD_MS = 1800;
var GROWTH_RATE = 0.14;
var DAY_MS = 864e5;
var GAME_PHASE_SHIFTS = {
  aviator: 0,
  jetx: 2350,
  spaceman: 4900,
  "avionix-1": 7150,
  jetx3: 9800,
  aviatrix: 12100,
  pepeta: 14650,
  bazooka: 17200,
  footballx: 19400,
  balloon: 21950,
  helicopterx: 24300,
  cricketx: 26850,
  aviarush: 29100,
  aero: 31600
};
var RED_NUMBERS = /* @__PURE__ */ new Set([
  1,
  3,
  5,
  7,
  9,
  12,
  14,
  16,
  18,
  19,
  21,
  23,
  25,
  27,
  30,
  32,
  34,
  36
]);
var WHEEL_VALS = [
  1.1,
  2,
  1.1,
  4,
  1.1,
  2,
  8,
  1.1,
  2,
  4,
  1.1,
  12,
  1.1,
  2,
  1.1,
  4,
  2,
  8,
  1.1,
  2,
  4,
  1.1,
  20,
  2
];
var PLINKO_BUCKETS = {
  low: [5.5, 2, 1.3, 1.1, 1, 0.3, 1, 1.1, 1.3, 2, 5.5],
  medium: [14, 4, 1.7, 1.1, 0.8, 0.2, 0.8, 1.1, 1.7, 4, 14],
  high: [48, 7.5, 2.2, 1.1, 0.4, 0.1, 0.4, 1.1, 2.2, 7.5, 48]
};
function defaultWinRateForMode(mode) {
  if (mode === "house_favor") return 22;
  if (mode === "player_boost") return 72;
  return 44;
}
function hashSeed(input) {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function deterministicFloat(gameId, dayIndex, roundIndex) {
  let s = hashSeed(`${gameId}:${dayIndex}:${roundIndex}`);
  s += 1831565813;
  let t = Math.imul(s ^ s >>> 15, 1 | s);
  t ^= t + Math.imul(t ^ t >>> 7, 61 | t);
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}
var MAX_CRASH_MULTIPLIER = 3e4;
function computeTargetRtp(mode, winRatePct) {
  const pct = Math.max(5, Math.min(95, Number(winRatePct) || 44));
  if (mode === "house_favor") {
    return Math.max(0.8, Math.min(0.91, 0.8 + (pct - 5) / 90 * 0.11));
  }
  if (mode === "player_boost") {
    return Math.max(0.96, Math.min(0.985, 0.96 + (pct - 5) / 90 * 0.025));
  }
  const offset = (pct - 44) / 51 * 0.025;
  return Math.max(0.91, Math.min(0.975, 0.95 + offset));
}
function sampleModeAwareCrash(gameId, dayIndex, roundIndex, mode, winRatePct, maxCap) {
  const safeCap = Math.max(1.05, Math.min(MAX_CRASH_MULTIPLIER, Number(maxCap) || MAX_CRASH_MULTIPLIER));
  const rtp = computeTargetRtp(mode, winRatePct);
  const cryptoU = crypto.randomInt(0, 1e9) / 1e9;
  const detU = deterministicFloat(gameId, dayIndex, roundIndex);
  const u = (cryptoU + detU) % 1;
  const instantEdge = 1 - rtp;
  if (u < instantEdge) {
    return 1;
  }
  const scaledU = Math.min(0.9999999, Math.max(0, (u - instantEdge) / rtp));
  const raw = 1 / Math.max(1e-7, 1 - scaledU);
  const clamped = Math.max(1, Math.min(safeCap, raw));
  return Number(clamped.toFixed(2));
}
function getFlightMs(crashPoint) {
  return Math.max(250, Math.round(Math.log(Math.max(1.01, crashPoint)) / GROWTH_RATE * 1e3));
}
function pickRouletteSummary(num) {
  if (num === 0) return "Green #0 (Zero)";
  const col = RED_NUMBERS.has(num) ? "Red" : "Black";
  const parity = num % 2 === 0 ? "Even" : "Odd";
  return `${col} #${num} (${parity})`;
}
var ServerCasinoControlEngine = class {
  constructor(dataDir, onControlChanged) {
    this.crashQueues = /* @__PURE__ */ new Map();
    this.resolvedCrashRounds = /* @__PURE__ */ new Map();
    this.filePath = path.join(dataDir, "casino_control.json");
    this.onControlChanged = onControlChanged;
    this.state = this.loadOrInitState();
    this.bootstrapCrashQueues();
    this.ensureAllPrecomputedPredictions();
  }
  loadOrInitState() {
    const fallback = {
      globalMode: "balanced",
      globalWinRatePct: 44,
      maxMultiplierCap: MAX_CRASH_MULTIPLIER,
      pausedGames: [],
      rulesByGame: {},
      precomputedNext: {},
      crashHistoryByGame: {},
      recentOutcomes: [],
      updatedAtIso: (/* @__PURE__ */ new Date()).toISOString()
    };
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = JSON.parse(fs.readFileSync(this.filePath, "utf8"));
        return {
          globalMode: raw.globalMode === "house_favor" || raw.globalMode === "player_boost" ? raw.globalMode : "balanced",
          globalWinRatePct: Number.isFinite(Number(raw.globalWinRatePct)) ? Math.max(5, Math.min(95, Number(raw.globalWinRatePct))) : 44,
          maxMultiplierCap: Number.isFinite(Number(raw.maxMultiplierCap)) ? Math.max(1.05, Math.min(MAX_CRASH_MULTIPLIER, Number(raw.maxMultiplierCap))) : MAX_CRASH_MULTIPLIER,
          pausedGames: Array.isArray(raw.pausedGames) ? raw.pausedGames.map(String).slice(0, 80) : [],
          rulesByGame: raw.rulesByGame && typeof raw.rulesByGame === "object" ? raw.rulesByGame : {},
          precomputedNext: raw.precomputedNext && typeof raw.precomputedNext === "object" ? raw.precomputedNext : {},
          crashHistoryByGame: raw.crashHistoryByGame && typeof raw.crashHistoryByGame === "object" ? raw.crashHistoryByGame : {},
          recentOutcomes: Array.isArray(raw.recentOutcomes) ? raw.recentOutcomes.slice(0, 40) : [],
          updatedAtIso: typeof raw.updatedAtIso === "string" && raw.updatedAtIso ? raw.updatedAtIso : (/* @__PURE__ */ new Date()).toISOString()
        };
      }
    } catch {
    }
    return fallback;
  }
  persistState(broadcast = false) {
    this.state.updatedAtIso = (/* @__PURE__ */ new Date()).toISOString();
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(this.state, null, 2));
    } catch {
    }
    if (broadcast && this.onControlChanged) {
      this.onControlChanged(this.getPublicConfig());
    }
  }
  getEffectiveRule(gameId) {
    const custom = this.state.rulesByGame[gameId];
    const mode = custom?.mode || this.state.globalMode;
    const winRatePct = typeof custom?.winRatePct === "number" ? Math.max(5, Math.min(95, custom.winRatePct)) : this.state.globalWinRatePct;
    const maxMultiplierCap = typeof custom?.maxMultiplierCap === "number" ? Math.max(1.05, Math.min(MAX_CRASH_MULTIPLIER, custom.maxMultiplierCap)) : this.state.maxMultiplierCap;
    const paused = Boolean(custom?.paused || this.state.pausedGames.includes(gameId));
    return {
      mode,
      winRatePct,
      maxMultiplierCap,
      paused,
      forcedQueue: Array.isArray(custom?.forcedQueue) ? custom.forcedQueue : []
    };
  }
  getPublicConfig() {
    const gameModes = {};
    for (const [gid, r] of Object.entries(this.state.rulesByGame)) {
      if (r?.mode) gameModes[gid] = r.mode;
    }
    const pausedSet = new Set(this.state.pausedGames);
    for (const [gid, r] of Object.entries(this.state.rulesByGame)) {
      if (r?.paused) pausedSet.add(gid);
    }
    return {
      globalMode: this.state.globalMode,
      globalWinRatePct: this.state.globalWinRatePct,
      maxMultiplierCap: this.state.maxMultiplierCap,
      pausedGames: Array.from(pausedSet).slice(0, 80),
      gameModes,
      updatedAtIso: this.state.updatedAtIso
    };
  }
  bootstrapCrashQueues() {
    const now = Date.now();
    const crashGames = CASINO_GAMES.filter((g) => g.engine === "crash");
    for (const g of crashGames) {
      this.ensureCrashQueueForGame(g.id, now);
    }
  }
  ensureCrashQueueForGame(gameId, nowMs = Date.now()) {
    let queue = this.crashQueues.get(gameId);
    const shift = GAME_PHASE_SHIFTS[gameId] ?? hashSeed(gameId) % 28 * 1e3;
    const dayIndex = Math.floor((nowMs + shift) / DAY_MS);
    if (!queue || queue.length === 0) {
      queue = [];
      const baseRoundIdx = Math.floor((nowMs + shift) % DAY_MS / 8e3);
      let cursor = nowMs - 800;
      const rule2 = this.getEffectiveRule(gameId);
      for (let i = 0; i < 7; i += 1) {
        const roundIndex = baseRoundIdx + i;
        const cp = sampleModeAwareCrash(
          gameId,
          dayIndex,
          roundIndex,
          rule2.mode,
          rule2.winRatePct,
          rule2.maxMultiplierCap
        );
        const flightMs = getFlightMs(cp);
        queue.push({
          roundIndex,
          roundKey: `${gameId}:${dayIndex}:${roundIndex}`,
          crashPoint: cp,
          overridden: false,
          startMs: cursor,
          waitMs: WAIT_MS,
          flightMs,
          holdMs: CRASH_HOLD_MS
        });
        cursor += WAIT_MS + flightMs + CRASH_HOLD_MS;
      }
      this.crashQueues.set(gameId, queue);
      if (!this.state.crashHistoryByGame[gameId] || this.state.crashHistoryByGame[gameId].length < 8) {
        const hist = [];
        for (let k = 1; k <= 14; k += 1) {
          hist.push(
            sampleModeAwareCrash(
              gameId,
              dayIndex,
              Math.max(0, baseRoundIdx - k),
              rule2.mode,
              rule2.winRatePct,
              rule2.maxMultiplierCap
            )
          );
        }
        this.state.crashHistoryByGame[gameId] = hist;
      }
    }
    let advanced = false;
    while (queue.length > 0) {
      const head = queue[0];
      const totalDuration = head.waitMs + head.flightMs + head.holdMs;
      if (nowMs < head.startMs + totalDuration) break;
      this.resolvedCrashRounds.set(head.roundKey, head.crashPoint);
      if (this.resolvedCrashRounds.size > 400) {
        const firstKey = this.resolvedCrashRounds.keys().next().value;
        if (firstKey) this.resolvedCrashRounds.delete(firstKey);
      }
      const prevHist = this.state.crashHistoryByGame[gameId] || [];
      this.state.crashHistoryByGame[gameId] = [head.crashPoint, ...prevHist].slice(0, 14);
      queue.shift();
      advanced = true;
    }
    const rule = this.getEffectiveRule(gameId);
    while (queue.length < 7) {
      const last = queue[queue.length - 1];
      const nextStart = last ? last.startMs + last.waitMs + last.flightMs + last.holdMs : nowMs;
      const nextIdx = last ? last.roundIndex + 1 : 1;
      const forcedNext = rule.forcedQueue.shift();
      let cp;
      let overridden = false;
      if (forcedNext && typeof forcedNext.payload?.crashPoint === "number") {
        cp = Math.max(1, Math.min(MAX_CRASH_MULTIPLIER, Number(forcedNext.payload.crashPoint)));
        overridden = true;
        if (this.state.rulesByGame[gameId]) {
          this.state.rulesByGame[gameId].forcedQueue = rule.forcedQueue;
        }
      } else {
        cp = sampleModeAwareCrash(
          gameId,
          dayIndex,
          nextIdx,
          rule.mode,
          rule.winRatePct,
          rule.maxMultiplierCap
        );
      }
      queue.push({
        roundIndex: nextIdx,
        roundKey: `${gameId}:${dayIndex}:${nextIdx}`,
        crashPoint: cp,
        overridden,
        startMs: nextStart,
        waitMs: WAIT_MS,
        flightMs: getFlightMs(cp),
        holdMs: CRASH_HOLD_MS
      });
      advanced = true;
    }
    if (advanced) {
      this.crashQueues.set(gameId, queue);
    }
    return queue;
  }
  getPublicCrashState(gameId, nowMs = Date.now()) {
    const rule = this.getEffectiveRule(gameId);
    const queue = this.ensureCrashQueueForGame(gameId, nowMs);
    const head = queue[0];
    const localMs = Math.max(0, nowMs - head.startMs);
    let phase = "waiting";
    let countdown = 0;
    let waitProgress = 0;
    let multiplier = 1;
    let elapsedFlightSec = 0;
    const history = [...this.state.crashHistoryByGame[gameId] || []];
    if (localMs < head.waitMs) {
      phase = "waiting";
      countdown = Math.max(1, Math.ceil((head.waitMs - localMs) / 1e3));
      waitProgress = localMs / head.waitMs;
      multiplier = 1;
    } else if (localMs < head.waitMs + head.flightMs) {
      phase = "flying";
      elapsedFlightSec = (localMs - head.waitMs) / 1e3;
      multiplier = Math.min(
        head.crashPoint,
        Number(Math.pow(Math.E, GROWTH_RATE * elapsedFlightSec).toFixed(2))
      );
    } else {
      phase = "crashed";
      elapsedFlightSec = head.flightMs / 1e3;
      multiplier = head.crashPoint;
      if (history[0] !== head.crashPoint) {
        history.unshift(head.crashPoint);
      }
    }
    return {
      ok: true,
      serverTime: nowMs,
      gameId,
      roundKey: head.roundKey,
      roundIndex: head.roundIndex,
      phase,
      countdown,
      waitProgress,
      multiplier,
      crashPoint: phase === "crashed" ? head.crashPoint : null,
      history: history.slice(0, 14),
      elapsedFlightSec,
      paused: rule.paused,
      maxMultiplierCap: rule.maxMultiplierCap,
      globalMode: rule.mode
    };
  }
  verifyCrashedRound(roundKey) {
    const known = this.resolvedCrashRounds.get(roundKey);
    if (typeof known === "number") return known;
    const gameId = String(roundKey || "").split(":")[0];
    if (!gameId) return null;
    const queue = this.ensureCrashQueueForGame(gameId, Date.now());
    const found = queue.find((r) => r.roundKey === roundKey);
    if (found) {
      const elapsed = Date.now() - found.startMs;
      if (elapsed >= found.waitMs + found.flightMs) {
        return found.crashPoint;
      }
    }
    return this.resolvedCrashRounds.get(roundKey) ?? null;
  }
  forceCrashAction(gameId, opts) {
    const now = Date.now();
    const queue = this.ensureCrashQueueForGame(gameId, now);
    const current = queue[0];
    if (opts.target === "current_now" && current) {
      const localMs = now - current.startMs;
      const elapsedFlightSec = Math.max(0.05, (localMs - current.waitMs) / 1e3);
      const liveMult = localMs < current.waitMs ? 1 : Math.min(
        current.crashPoint,
        Number(Math.pow(Math.E, GROWTH_RATE * elapsedFlightSec).toFixed(2))
      );
      current.crashPoint = liveMult;
      current.flightMs = Math.max(0, localMs - current.waitMs);
      current.overridden = true;
      this.resolvedCrashRounds.set(current.roundKey, liveMult);
      this.crashQueues.set(gameId, queue);
      this.persistState(true);
      return { ok: true, appliedTo: current.roundKey, crashPoint: liveMult };
    }
    const cp = Math.max(1, Math.min(MAX_CRASH_MULTIPLIER, Number(opts.crashPoint) || 2));
    let idxToPatch = 1;
    if (opts.target === "active" && current) {
      const localMs = now - current.startMs;
      if (localMs < current.waitMs) {
        idxToPatch = 0;
      } else if (localMs < current.waitMs + current.flightMs) {
        const elapsedFlightSec = Math.max(0, (localMs - current.waitMs) / 1e3);
        const liveMult = Number(Math.pow(Math.E, GROWTH_RATE * elapsedFlightSec).toFixed(2));
        if (cp >= liveMult) {
          idxToPatch = 0;
        }
      }
    }
    const targetRound = queue[idxToPatch];
    if (targetRound) {
      const oldTotal = targetRound.waitMs + targetRound.flightMs + targetRound.holdMs;
      targetRound.crashPoint = Number(cp.toFixed(2));
      targetRound.flightMs = getFlightMs(targetRound.crashPoint);
      targetRound.overridden = true;
      const newTotal = targetRound.waitMs + targetRound.flightMs + targetRound.holdMs;
      const diff = newTotal - oldTotal;
      for (let i = idxToPatch + 1; i < queue.length; i += 1) {
        queue[i].startMs += diff;
      }
      this.crashQueues.set(gameId, queue);
      this.persistState(true);
      return { ok: true, appliedTo: targetRound.roundKey, crashPoint: targetRound.crashPoint };
    }
    return { ok: false, error: "Could not schedule crash override." };
  }
  generateNonCrashPrediction(gameId, engine) {
    const rule = this.getEffectiveRule(gameId);
    const pWin = rule.winRatePct / 100;
    const rollWin = crypto.randomInt(0, 1e3) / 1e3 < pWin;
    const predictionId = `pred_${Date.now().toString(36)}_${crypto.randomBytes(2).toString("hex")}`;
    const generatedAtIso = (/* @__PURE__ */ new Date()).toISOString();
    if (engine === "roulette") {
      const num = crypto.randomInt(0, 37);
      return {
        predictionId,
        gameId,
        engine,
        source: "rng",
        summary: pickRouletteSummary(num),
        winProbabilityPct: rule.winRatePct,
        payload: { number: num },
        generatedAtIso
      };
    }
    if (engine === "slot") {
      let tier = "loss";
      let targetMult = 0;
      if (rollWin) {
        const bigRoll = crypto.randomInt(0, 100);
        if (bigRoll >= 86) {
          tier = "big_win";
          targetMult = Math.min(rule.maxMultiplierCap, [8, 12, 18, 25][crypto.randomInt(0, 4)]);
        } else {
          tier = "win";
          targetMult = Math.min(rule.maxMultiplierCap, [1.5, 2, 3, 5][crypto.randomInt(0, 4)]);
        }
      }
      return {
        predictionId,
        gameId,
        engine,
        source: "rng",
        summary: tier === "loss" ? "House Miss (No Match)" : `${tier === "big_win" ? "BIG WIN" : "WIN"} \xB7 ${targetMult}x`,
        winProbabilityPct: rule.winRatePct,
        payload: { outcome: tier, targetMultiplier: targetMult },
        generatedAtIso
      };
    }
    if (engine === "mines") {
      const safeClicksAllowed = rollWin ? crypto.randomInt(2, 7) : crypto.randomInt(0, 2);
      const summary = safeClicksAllowed === 0 ? "Trap First Tile (0 safe clicks)" : `Allows ${safeClicksAllowed} Safe Click${safeClicksAllowed === 1 ? "" : "s"} Before Bomb`;
      return {
        predictionId,
        gameId,
        engine,
        source: "rng",
        summary,
        winProbabilityPct: rule.winRatePct,
        payload: { safeClicksAllowed },
        generatedAtIso
      };
    }
    if (engine === "plinko") {
      const centerIndices = [4, 5, 6];
      const goodIndices = [0, 1, 2, 3, 7, 8, 9, 10];
      const bucketIndex = rollWin ? goodIndices[crypto.randomInt(0, goodIndices.length)] : centerIndices[crypto.randomInt(0, centerIndices.length)];
      const sampleMult = PLINKO_BUCKETS.medium[bucketIndex];
      return {
        predictionId,
        gameId,
        engine,
        source: "rng",
        summary: `Bucket #${bucketIndex + 1} (${sampleMult}x Medium Risk)`,
        winProbabilityPct: rule.winRatePct,
        payload: { bucketIndex },
        generatedAtIso
      };
    }
    if (engine === "wheel") {
      const losingIndices = WHEEL_VALS.map((v, i) => v <= 1.1 ? i : -1).filter((i) => i >= 0);
      const winningIndices = WHEEL_VALS.map((v, i) => v >= 2 && v <= rule.maxMultiplierCap ? i : -1).filter(
        (i) => i >= 0
      );
      const segmentIndex = rollWin && winningIndices.length > 0 ? winningIndices[crypto.randomInt(0, winningIndices.length)] : losingIndices[crypto.randomInt(0, losingIndices.length)];
      const mult = WHEEL_VALS[segmentIndex] || 1.1;
      return {
        predictionId,
        gameId,
        engine,
        source: "rng",
        summary: `Wheel Segment #${segmentIndex + 1} (${mult}x)`,
        winProbabilityPct: rule.winRatePct,
        payload: { segmentIndex, multiplier: mult },
        generatedAtIso
      };
    }
    if (engine === "dice") {
      const isLimbo = gameId.toLowerCase().includes("limbo");
      if (isLimbo) {
        const limboCrash = rollWin ? Number(Math.min(rule.maxMultiplierCap, 2 + crypto.randomInt(50, 900) / 100).toFixed(2)) : Number((1 + crypto.randomInt(0, 75) / 100).toFixed(2));
        return {
          predictionId,
          gameId,
          engine,
          source: "rng",
          summary: `Limbo Rocket Target ${limboCrash}x`,
          winProbabilityPct: rule.winRatePct,
          payload: { limboCrash, outcome: rollWin ? "win" : "loss" },
          generatedAtIso
        };
      }
      const diceRoll = Number((crypto.randomInt(100, 9999) / 100).toFixed(2));
      return {
        predictionId,
        gameId,
        engine,
        source: "rng",
        summary: `Dice ${rollWin ? "Favors Player" : "Favors House"} (Est. ${diceRoll})`,
        winProbabilityPct: rule.winRatePct,
        payload: { outcome: rollWin ? "win" : "loss", suggestedRoll: diceRoll },
        generatedAtIso
      };
    }
    if (engine === "blackjack" || engine === "baccarat") {
      const winner2 = rollWin ? "player" : crypto.randomInt(0, 100) < 9 ? "tie" : "dealer";
      return {
        predictionId,
        gameId,
        engine,
        source: "rng",
        summary: winner2 === "player" ? "Player Hand Wins" : winner2 === "tie" ? "Push / Tie Draw" : "House / Dealer Wins",
        winProbabilityPct: rule.winRatePct,
        payload: { winner: winner2 },
        generatedAtIso
      };
    }
    const vType = gameId.includes("box") || gameId.includes("color") ? "box" : "match";
    if (vType === "box") {
      const boxMult = rollWin ? Math.min(rule.maxMultiplierCap, [1.5, 2.5, 4, 8][crypto.randomInt(0, 4)]) : 0;
      return {
        predictionId,
        gameId,
        engine,
        source: "rng",
        summary: boxMult > 0 ? `Winning Box ${boxMult}x` : "Empty Box (0x)",
        winProbabilityPct: rule.winRatePct,
        payload: { boxMult, outcome: boxMult > 0 ? "win" : "loss" },
        generatedAtIso
      };
    }
    const homeGoals = rollWin ? crypto.randomInt(1, 4) : crypto.randomInt(0, 2);
    const awayGoals = rollWin ? crypto.randomInt(0, Math.max(1, homeGoals)) : homeGoals + crypto.randomInt(0, 2);
    const winner = homeGoals > awayGoals ? "home" : homeGoals < awayGoals ? "away" : "draw";
    return {
      predictionId,
      gameId,
      engine,
      source: "rng",
      summary: `Virtual Score ${homeGoals} - ${awayGoals} (${winner.toUpperCase()})`,
      winProbabilityPct: rule.winRatePct,
      payload: { homeGoals, awayGoals, winner },
      generatedAtIso
    };
  }
  ensureAllPrecomputedPredictions() {
    let changed = false;
    for (const g of CASINO_GAMES) {
      if (g.engine === "crash") continue;
      if (!this.state.precomputedNext[g.id]) {
        this.state.precomputedNext[g.id] = this.generateNonCrashPrediction(g.id, g.engine);
        changed = true;
      }
    }
    if (changed) this.persistState(false);
  }
  getAdminSnapshot() {
    const now = Date.now();
    const crashGames = CASINO_GAMES.filter((g) => g.engine === "crash").map((g) => {
      const queue = this.ensureCrashQueueForGame(g.id, now);
      const pub = this.getPublicCrashState(g.id, now);
      const rule = this.getEffectiveRule(g.id);
      return {
        gameId: g.id,
        title: g.title,
        provider: g.provider,
        phase: pub.phase,
        countdown: pub.countdown,
        liveMultiplier: pub.multiplier,
        currentCrashPoint: queue[0]?.crashPoint ?? 1.5,
        currentRoundKey: queue[0]?.roundKey ?? "",
        currentOverridden: Boolean(queue[0]?.overridden),
        nextPredictions: queue.slice(1, 6).map((r) => ({
          roundKey: r.roundKey,
          roundIndex: r.roundIndex,
          crashPoint: r.crashPoint,
          overridden: r.overridden,
          startsInSec: Math.max(0, Math.round((r.startMs - now) / 1e3))
        })),
        rule
      };
    });
    this.ensureAllPrecomputedPredictions();
    const otherGames = CASINO_GAMES.filter((g) => g.engine !== "crash").map((g) => {
      const rule = this.getEffectiveRule(g.id);
      const forced = rule.forcedQueue[0];
      const pre = this.state.precomputedNext[g.id];
      const nextPrediction = forced ? {
        predictionId: forced.id,
        gameId: g.id,
        engine: g.engine,
        source: "forced",
        summary: forced.label,
        winProbabilityPct: rule.winRatePct,
        payload: forced.payload,
        generatedAtIso: forced.createdAtIso
      } : pre;
      return {
        gameId: g.id,
        title: g.title,
        category: g.category,
        engine: g.engine,
        provider: g.provider,
        rule,
        forcedCount: rule.forcedQueue.length,
        nextPrediction
      };
    });
    return {
      globalMode: this.state.globalMode,
      globalWinRatePct: this.state.globalWinRatePct,
      maxMultiplierCap: this.state.maxMultiplierCap,
      pausedGames: this.getPublicConfig().pausedGames,
      crashGames,
      otherGames,
      recentOutcomes: this.state.recentOutcomes.slice(0, 30),
      updatedAtIso: this.state.updatedAtIso
    };
  }
  updateSettings(body) {
    if (body.globalMode === "balanced" || body.globalMode === "house_favor" || body.globalMode === "player_boost") {
      this.state.globalMode = body.globalMode;
      if (body.globalWinRatePct === void 0) {
        this.state.globalWinRatePct = defaultWinRateForMode(body.globalMode);
      }
    }
    if (typeof body.globalWinRatePct === "number" && Number.isFinite(body.globalWinRatePct)) {
      this.state.globalWinRatePct = Math.max(5, Math.min(95, Math.round(body.globalWinRatePct)));
    }
    if (typeof body.maxMultiplierCap === "number" && Number.isFinite(body.maxMultiplierCap)) {
      this.state.maxMultiplierCap = Math.max(
        1.05,
        Math.min(MAX_CRASH_MULTIPLIER, Number(body.maxMultiplierCap))
      );
    }
    if (Array.isArray(body.pausedGames)) {
      this.state.pausedGames = body.pausedGames.map((s) => String(s).trim()).filter(Boolean).slice(0, 80);
    }
    if (body.gamePatch && body.gamePatch.gameId) {
      const gid = String(body.gamePatch.gameId).trim();
      const existing = this.getEffectiveRule(gid);
      const nextMode = body.gamePatch.mode === "balanced" || body.gamePatch.mode === "house_favor" || body.gamePatch.mode === "player_boost" ? body.gamePatch.mode : existing.mode;
      const nextWin = typeof body.gamePatch.winRatePct === "number" ? Math.max(5, Math.min(95, Math.round(body.gamePatch.winRatePct))) : body.gamePatch.mode ? defaultWinRateForMode(nextMode) : existing.winRatePct;
      const nextCap = typeof body.gamePatch.maxMultiplierCap === "number" ? Math.max(1.05, Math.min(MAX_CRASH_MULTIPLIER, Number(body.gamePatch.maxMultiplierCap))) : existing.maxMultiplierCap;
      const nextPaused = typeof body.gamePatch.paused === "boolean" ? body.gamePatch.paused : existing.paused;
      if (nextPaused) {
        if (!this.state.pausedGames.includes(gid)) this.state.pausedGames.push(gid);
      } else {
        this.state.pausedGames = this.state.pausedGames.filter((x) => x !== gid);
      }
      this.state.rulesByGame[gid] = {
        mode: nextMode,
        winRatePct: nextWin,
        maxMultiplierCap: nextCap,
        paused: nextPaused,
        forcedQueue: existing.forcedQueue
      };
      const gameObj = CASINO_GAMES.find((g) => g.id === gid);
      if (gameObj && gameObj.engine !== "crash") {
        this.state.precomputedNext[gid] = this.generateNonCrashPrediction(gid, gameObj.engine);
      }
    } else {
      for (const g of CASINO_GAMES) {
        if (g.engine === "crash") continue;
        this.state.precomputedNext[g.id] = this.generateNonCrashPrediction(g.id, g.engine);
      }
    }
    this.persistState(true);
    return this.getAdminSnapshot();
  }
  queueForcedPrediction(gameId, payload, label) {
    const game = CASINO_GAMES.find((g) => g.id === gameId);
    if (!game) return { ok: false, error: "Unknown casino game ID." };
    if (game.engine === "crash") {
      const target = payload.action === "crash_now" ? "current_now" : payload.target === "active" ? "active" : "next";
      return this.forceCrashAction(gameId, {
        target,
        crashPoint: typeof payload.crashPoint === "number" ? payload.crashPoint : void 0
      });
    }
    const existing = this.getEffectiveRule(gameId);
    const forced = {
      id: `frc_${Date.now().toString(36)}_${crypto.randomBytes(2).toString("hex")}`,
      label: String(label || "Admin Forced Outcome").slice(0, 120),
      payload,
      createdAtIso: (/* @__PURE__ */ new Date()).toISOString()
    };
    this.state.rulesByGame[gameId] = {
      ...existing,
      forcedQueue: [forced, ...existing.forcedQueue].slice(0, 10)
    };
    this.persistState(true);
    return { ok: true, forced };
  }
  clearForcedPredictions(gameId) {
    const existing = this.getEffectiveRule(gameId);
    this.state.rulesByGame[gameId] = { ...existing, forcedQueue: [] };
    this.persistState(true);
  }
  resolveRoundOutcome(gameId, betParams = {}) {
    const game = CASINO_GAMES.find((g) => g.id === gameId);
    const engine = game?.engine || "slot";
    const rule = this.getEffectiveRule(gameId);
    if (rule.paused) {
      return {
        ok: false,
        paused: true,
        error: `${game?.title || "This game"} is temporarily paused by Admin.`
      };
    }
    let chosenPayload;
    let chosenSummary;
    let source;
    const custom = this.state.rulesByGame[gameId];
    if (custom && custom.forcedQueue.length > 0) {
      const forced = custom.forcedQueue.shift();
      chosenPayload = forced.payload || {};
      chosenSummary = forced.label;
      source = "forced";
    } else {
      const pre = this.state.precomputedNext[gameId] || this.generateNonCrashPrediction(gameId, engine);
      chosenPayload = pre.payload || {};
      chosenSummary = pre.summary;
      source = "rng";
    }
    const finalOutcome = this.materializeOutcome(gameId, engine, chosenPayload, betParams, rule);
    this.state.recentOutcomes = [
      {
        id: `out_${Date.now().toString(36)}_${crypto.randomBytes(2).toString("hex")}`,
        gameId,
        gameTitle: game?.title || gameId,
        engine,
        summary: chosenSummary,
        source,
        createdAtIso: (/* @__PURE__ */ new Date()).toISOString()
      },
      ...this.state.recentOutcomes
    ].slice(0, 40);
    if (engine !== "crash") {
      this.state.precomputedNext[gameId] = this.generateNonCrashPrediction(gameId, engine);
    }
    this.persistState(true);
    return {
      ok: true,
      gameId,
      engine,
      maxMultiplierCap: rule.maxMultiplierCap,
      outcome: finalOutcome
    };
  }
  materializeOutcome(gameId, engine, payload, betParams, rule) {
    if (engine === "dice") {
      const isLimbo = Boolean(betParams.isLimbo) || gameId.toLowerCase().includes("limbo");
      if (isLimbo) {
        const crash = Math.max(
          1,
          Math.min(
            rule.maxMultiplierCap,
            Number(payload.limboCrash ?? (payload.outcome === "win" ? 3.5 : 1.05))
          )
        );
        return { crashMultiplier: Number(crash.toFixed(2)) };
      }
      const mode = betParams.diceMode === "under" ? "under" : "over";
      const target = Math.max(5, Math.min(95, Number(betParams.diceTarget) || 50));
      if (typeof payload.exactRoll === "number") {
        return { roll: Math.max(0.01, Math.min(99.99, Number(payload.exactRoll))) };
      }
      const shouldWin = payload.outcome === "win";
      let roll;
      if (mode === "over") {
        if (shouldWin) {
          const minR = Math.min(99.9, target + 0.25);
          roll = minR + crypto.randomInt(0, 1e3) / 1e3 * Math.max(0.1, 99.99 - minR);
        } else {
          roll = 0.01 + crypto.randomInt(0, 1e3) / 1e3 * Math.max(0.1, target - 0.1);
        }
      } else {
        if (shouldWin) {
          roll = 0.01 + crypto.randomInt(0, 1e3) / 1e3 * Math.max(0.1, target - 0.2);
        } else {
          const minR = Math.min(99.9, target + 0.1);
          roll = minR + crypto.randomInt(0, 1e3) / 1e3 * Math.max(0.1, 99.99 - minR);
        }
      }
      return { roll: Number(roll.toFixed(2)) };
    }
    if (engine === "roulette") {
      const n = Number(payload.number);
      const number = Number.isInteger(n) && n >= 0 && n <= 36 ? n : crypto.randomInt(0, 37);
      return { number };
    }
    if (engine === "slot") {
      const outcome = payload.outcome === "big_win" || payload.outcome === "win" || payload.outcome === "loss" ? payload.outcome : "loss";
      const mult = Number(payload.targetMultiplier);
      return {
        outcome,
        targetMultiplier: Number.isFinite(mult) && mult > 0 ? Math.min(rule.maxMultiplierCap, mult) : 0
      };
    }
    if (engine === "mines") {
      const safeClicksAllowed = Number.isFinite(Number(payload.safeClicksAllowed)) ? Math.max(0, Math.min(20, Math.round(Number(payload.safeClicksAllowed)))) : 3;
      return { safeClicksAllowed };
    }
    if (engine === "plinko") {
      const b = Number(payload.bucketIndex);
      const bucketIndex = Number.isInteger(b) && b >= 0 && b <= 10 ? b : 5;
      return { bucketIndex };
    }
    if (engine === "wheel") {
      const s = Number(payload.segmentIndex);
      const segmentIndex = Number.isInteger(s) && s >= 0 && s < WHEEL_VALS.length ? s : 0;
      return {
        segmentIndex,
        multiplier: Math.min(rule.maxMultiplierCap, WHEEL_VALS[segmentIndex] || 1.1)
      };
    }
    if (engine === "blackjack" || engine === "baccarat") {
      const winner = payload.winner === "player" || payload.winner === "dealer" || payload.winner === "tie" ? payload.winner : "dealer";
      return { winner };
    }
    return {
      homeGoals: typeof payload.homeGoals === "number" ? payload.homeGoals : void 0,
      awayGoals: typeof payload.awayGoals === "number" ? payload.awayGoals : void 0,
      winner: payload.winner,
      boxMult: typeof payload.boxMult === "number" ? Math.min(rule.maxMultiplierCap, payload.boxMult) : void 0
    };
  }
};

// serverSasaPay.ts
import crypto2 from "crypto";
import fs2 from "fs";
import path2 from "path";
var SASAPAY_NETWORK_CODES = {
  mpesa: "63902",
  airtel: "63903",
  tkash: "63907",
  sasapay: "0"
};
var VALID_KE_LOCAL_RE = /^0(?:10|11|7[012456789])\d{7}$/;
var VALID_KE_INTL_RE = /^\+?254((?:10|11|7[012456789])\d{7})$/;
var DUP_DIAL_RE = /^(?:254254|256256|255255|250250)/;
function cleanRawPhone(raw) {
  return String(raw || "").replace(/[\s\-().]/g, "").trim();
}
function detectKenyanNetwork(localKe) {
  if (/^010\d{7}$/.test(localKe) || /^078\d{7}$/.test(localKe) || /^075[0-6]\d{6}$/.test(localKe) || /^0762\d{6}$/.test(localKe)) {
    return "airtel";
  }
  return "mpesa";
}
function resolveSasaPayNetworkCode(channel, localKe) {
  const c = String(channel || "").trim().toLowerCase();
  if (c === "airtel" || c === "airtel_ke") return SASAPAY_NETWORK_CODES.airtel;
  if (c === "tkash" || c === "tkash_ke") return SASAPAY_NETWORK_CODES.tkash;
  if (c === "sasapay_wallet" || c === "sasapay") return SASAPAY_NETWORK_CODES.sasapay;
  if (c === "mpesa" || c === "mpesa_ke") return SASAPAY_NETWORK_CODES.mpesa;
  if (localKe) return SASAPAY_NETWORK_CODES[detectKenyanNetwork(localKe)];
  return SASAPAY_NETWORK_CODES.mpesa;
}
function normalizeSasaPayPhone(raw, requestedCountry = "KE", requestedChannel) {
  const clean = cleanRawPhone(raw);
  if (!clean) {
    return { valid: false, error: "Enter a mobile phone number." };
  }
  if (/[^\d+]/.test(clean) || clean.lastIndexOf("+") > 0) {
    return { valid: false, error: "Phone number may only contain digits and a leading + sign." };
  }
  const strippedPlus = clean.replace(/^\+/, "");
  if (DUP_DIAL_RE.test(strippedPlus)) {
    return {
      valid: false,
      error: "Duplicate country code detected (e.g. 254254...). Enter the country code once or start with 07/01."
    };
  }
  if (VALID_KE_LOCAL_RE.test(clean)) {
    const normalized = `254${clean.slice(1)}`;
    const suggested = detectKenyanNetwork(clean);
    return {
      valid: true,
      isKenyan: true,
      countryCode: "KE",
      normalizedSasaPay: normalized,
      localKe: clean,
      e164: `+${normalized}`,
      suggestedNetwork: suggested,
      networkCode: resolveSasaPayNetworkCode(requestedChannel, clean)
    };
  }
  const keIntl = clean.match(VALID_KE_INTL_RE);
  if (keIntl) {
    const localKe = `0${keIntl[1]}`;
    const normalized = `254${keIntl[1]}`;
    const suggested = detectKenyanNetwork(localKe);
    return {
      valid: true,
      isKenyan: true,
      countryCode: "KE",
      normalizedSasaPay: normalized,
      localKe,
      e164: `+${normalized}`,
      suggestedNetwork: suggested,
      networkCode: resolveSasaPayNetworkCode(requestedChannel, localKe)
    };
  }
  const upperCc = String(requestedCountry || "KE").trim().toUpperCase();
  const isKeAttempt = upperCc === "KE" && !/^(?:\+|00)(?!254)/.test(clean) || /^(?:\+|00)?254/.test(clean);
  if (isKeAttempt) {
    return {
      valid: false,
      error: "Invalid Kenyan mobile number. Use 07XXXXXXXX, 01XXXXXXXX, 254XXXXXXXXX, or +254XXXXXXXXX with valid prefix (010, 011, 070\u2013072, 074\u2013079)."
    };
  }
  const intlCandidate = clean.startsWith("00") ? `+${clean.slice(2)}` : clean.startsWith("+") ? clean : `+${clean}`;
  if (!/^\+[1-9]\d{6,14}$/.test(intlCandidate)) {
    return {
      valid: false,
      error: "Enter a valid international phone number including country dialing code (e.g. +256771234567, +12025550123)."
    };
  }
  return {
    valid: true,
    isKenyan: false,
    countryCode: upperCc || "GLOBAL",
    normalizedSasaPay: intlCandidate.slice(1),
    localKe: null,
    e164: intlCandidate,
    suggestedNetwork: null,
    networkCode: null
  };
}
function computeDepositFee(amount, limits) {
  const safePaid = Math.max(0, Math.round(amount));
  const flat = Math.max(0, Number(limits.depositFeeFlat) || 0);
  const pct = Math.max(0, Math.min(20, Number(limits.depositFeePct) || 0));
  const fee = Math.min(safePaid, Math.round(flat + safePaid * pct / 100));
  return {
    creditAmount: Math.max(0, safePaid - fee),
    fee,
    chargeAmount: safePaid
  };
}
function computeWithdrawalFee(amount, limits) {
  const safeAmt = Math.max(0, Math.round(amount));
  const flat = Math.max(0, Number(limits.withdrawFeeFlat) || 0);
  const pct = Math.max(0, Math.min(20, Number(limits.withdrawFeePct) || 0));
  const fee = Math.min(safeAmt, Math.round(flat + safeAmt * pct / 100));
  return {
    fee,
    totalDebit: safeAmt,
    netPayout: Math.max(0, safeAmt - fee)
  };
}
function defaultSasaPaySettings() {
  return {
    environment: "sandbox",
    channels: {
      mpesaDeposit: true,
      airtelDeposit: true,
      tkashDeposit: false,
      sasapayWalletDeposit: true,
      cardDeposit: false,
      intlCardDeposit: false,
      paymentLinkDeposit: false,
      mpesaWithdraw: true,
      airtelWithdraw: true,
      tkashWithdraw: false,
      sasapayWalletWithdraw: true
    },
    limits: {
      minDeposit: 50,
      maxDeposit: 25e4,
      minWithdraw: 150,
      maxWithdraw: 15e4,
      depositFeeFlat: 0,
      depositFeePct: 10,
      withdrawFeeFlat: 0,
      withdrawFeePct: 10,
      requireManualApprovalAbove: 5e4,
      indicativeUsdToKesRate: 129
    },
    updatedAtIso: (/* @__PURE__ */ new Date()).toISOString()
  };
}
function sanitizeSasaPaySettings(input, fallback = defaultSasaPaySettings()) {
  const ch = input?.channels || {};
  const lim = input?.limits || {};
  const clampNum = (v, def, min, max) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return def;
    return Math.min(max, Math.max(min, n));
  };
  const minDeposit = Math.round(clampNum(lim.minDeposit, fallback.limits.minDeposit, 1, 1e5));
  const maxDeposit = Math.round(clampNum(lim.maxDeposit, fallback.limits.maxDeposit, minDeposit, 1e6));
  const minWithdraw = Math.round(clampNum(lim.minWithdraw, fallback.limits.minWithdraw, 1, 1e5));
  const maxWithdraw = Math.round(clampNum(lim.maxWithdraw, fallback.limits.maxWithdraw, minWithdraw, 1e6));
  return {
    environment: input?.environment === "production" ? "production" : input?.environment === "sandbox" ? "sandbox" : fallback.environment,
    channels: {
      mpesaDeposit: ch.mpesaDeposit !== void 0 ? Boolean(ch.mpesaDeposit) : fallback.channels.mpesaDeposit,
      airtelDeposit: ch.airtelDeposit !== void 0 ? Boolean(ch.airtelDeposit) : fallback.channels.airtelDeposit,
      tkashDeposit: ch.tkashDeposit !== void 0 ? Boolean(ch.tkashDeposit) : fallback.channels.tkashDeposit,
      sasapayWalletDeposit: ch.sasapayWalletDeposit !== void 0 ? Boolean(ch.sasapayWalletDeposit) : fallback.channels.sasapayWalletDeposit,
      cardDeposit: ch.cardDeposit !== void 0 ? Boolean(ch.cardDeposit) : fallback.channels.cardDeposit,
      intlCardDeposit: ch.intlCardDeposit !== void 0 ? Boolean(ch.intlCardDeposit) : fallback.channels.intlCardDeposit,
      paymentLinkDeposit: ch.paymentLinkDeposit !== void 0 ? Boolean(ch.paymentLinkDeposit) : fallback.channels.paymentLinkDeposit,
      mpesaWithdraw: ch.mpesaWithdraw !== void 0 ? Boolean(ch.mpesaWithdraw) : fallback.channels.mpesaWithdraw,
      airtelWithdraw: ch.airtelWithdraw !== void 0 ? Boolean(ch.airtelWithdraw) : fallback.channels.airtelWithdraw,
      tkashWithdraw: ch.tkashWithdraw !== void 0 ? Boolean(ch.tkashWithdraw) : fallback.channels.tkashWithdraw,
      sasapayWalletWithdraw: ch.sasapayWalletWithdraw !== void 0 ? Boolean(ch.sasapayWalletWithdraw) : fallback.channels.sasapayWalletWithdraw
    },
    limits: {
      minDeposit,
      maxDeposit,
      minWithdraw,
      maxWithdraw,
      depositFeeFlat: Math.round(clampNum(lim.depositFeeFlat, fallback.limits.depositFeeFlat, 0, 5e3)),
      depositFeePct: Number(clampNum(lim.depositFeePct, fallback.limits.depositFeePct, 0, 20).toFixed(2)),
      withdrawFeeFlat: Math.round(clampNum(lim.withdrawFeeFlat, fallback.limits.withdrawFeeFlat, 0, 5e3)),
      withdrawFeePct: Number(clampNum(lim.withdrawFeePct, fallback.limits.withdrawFeePct, 0, 20).toFixed(2)),
      requireManualApprovalAbove: Math.round(
        clampNum(lim.requireManualApprovalAbove, fallback.limits.requireManualApprovalAbove, 1e3, 1e6)
      ),
      indicativeUsdToKesRate: Number(
        clampNum(lim.indicativeUsdToKesRate, fallback.limits.indicativeUsdToKesRate, 50, 300).toFixed(2)
      )
    },
    updatedAtIso: (/* @__PURE__ */ new Date()).toISOString()
  };
}
function createSasaPaySettingsStore(dataDir) {
  const settingsFile = path2.join(dataDir, "sasapay_config.json");
  const auditFile = path2.join(dataDir, "financial_audit_log.json");
  let settings = defaultSasaPaySettings();
  let auditLogs = [];
  try {
    if (fs2.existsSync(settingsFile)) {
      const parsed = JSON.parse(fs2.readFileSync(settingsFile, "utf8"));
      settings = sanitizeSasaPaySettings(parsed, settings);
    }
  } catch {
    settings = defaultSasaPaySettings();
  }
  try {
    if (fs2.existsSync(auditFile)) {
      const parsed = JSON.parse(fs2.readFileSync(auditFile, "utf8"));
      if (Array.isArray(parsed)) auditLogs = parsed.slice(0, 500);
    }
  } catch {
    auditLogs = [];
  }
  const persistSettings = () => {
    try {
      if (!fs2.existsSync(dataDir)) fs2.mkdirSync(dataDir, { recursive: true });
      const tmp = `${settingsFile}.${process.pid}.tmp`;
      fs2.writeFileSync(tmp, JSON.stringify(settings, null, 2));
      fs2.renameSync(tmp, settingsFile);
    } catch {
    }
  };
  const persistAudit = () => {
    try {
      if (!fs2.existsSync(dataDir)) fs2.mkdirSync(dataDir, { recursive: true });
      const tmp = `${auditFile}.${process.pid}.tmp`;
      fs2.writeFileSync(tmp, JSON.stringify(auditLogs.slice(0, 500), null, 2));
      fs2.renameSync(tmp, auditFile);
    } catch {
    }
  };
  return {
    getSettings: () => settings,
    updateSettings: (next) => {
      settings = sanitizeSasaPaySettings(next, settings);
      persistSettings();
      return settings;
    },
    getAuditLogs: (limit = 100) => auditLogs.slice(0, Math.min(500, Math.max(1, limit))),
    appendAuditLog: (entry) => {
      const row = {
        ...entry,
        id: `aud_${Date.now().toString(36)}_${crypto2.randomBytes(3).toString("hex")}`,
        createdAtIso: (/* @__PURE__ */ new Date()).toISOString()
      };
      auditLogs = [row, ...auditLogs].slice(0, 500);
      persistAudit();
      return row;
    }
  };
}
var SASAPAY_COMPLETED_STATUSES = /* @__PURE__ */ new Set([
  "success",
  "successful",
  "completed",
  "complete",
  "paid",
  "settled",
  "succeeded"
]);
var SASAPAY_PENDING_STATUSES = /* @__PURE__ */ new Set([
  "pending",
  "processing",
  "initiated",
  "queued",
  "in_progress",
  "in progress",
  "awaiting_payment",
  "awaiting payment"
]);
var SASAPAY_FAILED_STATUSES = /* @__PURE__ */ new Set([
  "failed",
  "fail",
  "cancelled",
  "canceled",
  "expired",
  "rejected",
  "reversed",
  "timeout",
  "timed_out",
  "insufficient_funds",
  "declined",
  "error"
]);
function parseNumericAmount(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : void 0;
  if (typeof value === "string") {
    const cleaned = value.replace(/[,\sKESkshUSDusd]/gi, "").trim();
    if (!cleaned) return void 0;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : void 0;
  }
  return void 0;
}
function parseOptionalPaidBoolean(value) {
  if (value === true) return true;
  if (value === false) return false;
  if (typeof value === "string") {
    const lower = value.trim().toLowerCase();
    if (lower === "true" || lower === "1" || lower === "yes") return true;
    if (lower === "false" || lower === "0" || lower === "no") return false;
  }
  return void 0;
}
function unwrapNestedPayload(rawInput) {
  const root = rawInput && typeof rawInput === "object" && !Array.isArray(rawInput) ? rawInput : {};
  const level1Raw = root.data ?? root.Data ?? root.result ?? root.Result;
  const level1 = level1Raw && typeof level1Raw === "object" && !Array.isArray(level1Raw) ? level1Raw : {};
  const level2Raw = level1.data ?? level1.Data;
  const level2 = level2Raw && typeof level2Raw === "object" && !Array.isArray(level2Raw) ? level2Raw : {};
  const merged = {};
  const applyNonEmpty = (src) => {
    for (const [k, v] of Object.entries(src)) {
      if (k === "data" || k === "Data" || k === "result" || k === "Result") continue;
      if (v !== void 0 && v !== null && v !== "") {
        merged[k] = v;
      }
    }
  };
  applyNonEmpty(level2);
  applyNonEmpty(level1);
  applyNonEmpty(root);
  return {
    merged,
    nested: Object.keys(level2).length > 0 ? level2 : level1,
    hasNestedData: Object.keys(level1).length > 0 || Object.keys(level2).length > 0
  };
}
function collectUniqueStrings(values) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const val of values) {
    if (val === void 0 || val === null) continue;
    const s = String(val).trim();
    if (s && !seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
  }
  return out;
}
function parseSasaPayCallbackPayload(rawInput) {
  const { merged, nested, hasNestedData } = unwrapNestedPayload(rawInput);
  const referenceCandidates = collectUniqueStrings([
    merged.MerchantTransactionReference,
    merged.MerchantReference,
    merged.MerchantRequestID,
    merged.CheckoutRequestID,
    merged.CheckoutRequestId,
    merged.CheckoutId,
    merged.PaymentReference,
    merged.AccountReference,
    merged.AccountNumber,
    merged.OriginatorConversationID,
    merged.ConversationID,
    merged.InvoiceNumber,
    merged.BillRefNumber,
    merged.TransactionReference,
    nested.MerchantTransactionReference,
    nested.MerchantReference,
    nested.MerchantRequestID,
    nested.CheckoutRequestID,
    nested.CheckoutRequestId,
    nested.CheckoutId,
    nested.PaymentReference,
    nested.AccountReference,
    nested.AccountNumber
  ]);
  const merchantCode = String(
    merged.MerchantCode ?? merged.BusinessShortCode ?? merged.ShortCode ?? ""
  ).trim();
  const checkoutRequestId = String(
    merged.CheckoutRequestID ?? merged.CheckoutRequestId ?? merged.CheckoutId ?? ""
  ).trim();
  const merchantTransactionRef = String(
    merged.MerchantTransactionReference ?? merged.MerchantReference ?? merged.PaymentReference ?? merged.AccountReference ?? ""
  ).trim();
  const receiptNumber = String(
    merged.MpesaReceiptNumber ?? merged.MPesaReceiptNumber ?? merged.TransactionCode ?? merged.SasaPayTransactionCode ?? merged.TransID ?? merged.ThirdPartyTransactionCode ?? merged.ThirdPartyTransID ?? ""
  ).trim();
  const amount = parseNumericAmount(
    merged.AmountPaid ?? merged.PaidAmount ?? merged.TransAmount ?? merged.TransactionAmount ?? merged.RequestedAmount ?? merged.NetAmount ?? merged.Amount
  );
  const currency = String(merged.Currency ?? merged.currency ?? "").trim().toUpperCase();
  const resultCode = String(
    nested.ResultCode ?? merged.ResultCode ?? nested.ResponseCode ?? nested.responseCode ?? merged.ResponseCode ?? merged.responseCode ?? ""
  ).trim();
  const resultDesc = String(
    nested.ResultDescription ?? nested.ResultDesc ?? merged.ResultDescription ?? merged.ResultDesc ?? nested.ResponseDescription ?? merged.ResponseDescription ?? nested.Message ?? merged.Message ?? merged.message ?? merged.detail ?? ""
  ).trim();
  const statusText = String(
    nested.TransactionStatus ?? nested.Status ?? nested.status ?? merged.TransactionStatus ?? merged.Status ?? (typeof merged.status === "string" ? merged.status : "") ?? ""
  ).trim().toLowerCase();
  const paidFlag = parseOptionalPaidBoolean(nested.Paid ?? merged.Paid);
  return {
    referenceCandidates,
    primaryReference: referenceCandidates[0] || "",
    merchantCode,
    checkoutRequestId,
    merchantTransactionRef,
    receiptNumber,
    amount,
    currency,
    resultCode,
    resultDesc,
    statusText,
    paidFlag,
    hasNestedData,
    mergedFields: merged
  };
}
function extractSasaPayStatusResult(rawInput) {
  const parsed = parseSasaPayCallbackPayload(rawInput);
  const { merged, nested } = unwrapNestedPayload(rawInput);
  const hasNestedPayload = Object.keys(nested).length > 0;
  const authoritativeCode = String(
    hasNestedPayload ? nested.ResultCode ?? "" : merged.ResultCode ?? ""
  ).trim();
  const responseCode = String(merged.ResponseCode ?? "").trim();
  const effectiveStatusText = String(
    nested.TransactionStatus ?? nested.Status ?? nested.status ?? merged.TransactionStatus ?? merged.Status ?? (typeof merged.status === "string" ? merged.status : "")
  ).trim().toLowerCase();
  const isReversedFlag = parseOptionalPaidBoolean(nested.IsReversed ?? merged.IsReversed);
  const isPendingText = SASAPAY_PENDING_STATUSES.has(effectiveStatusText) || /\b(pending|processing|awaiting|in[ _-]?progress|initiated|queued|waiting for)\b/i.test(
    parsed.resultDesc
  );
  const hasExplicitFailureText = /\b(fail(ed|ure)?|cancel(l?ed)?|expir(ed|y)|reject(ed)?|revers(ed|al)|declin(ed)?|insufficient|timeout|timed[ _-]?out|wrong pin|invalid pin|ds timeout|unable to lock|not exist|not found)\b/i.test(
    parsed.resultDesc
  );
  let status = "pending";
  if (isReversedFlag === true || SASAPAY_FAILED_STATUSES.has(effectiveStatusText) || !isPendingText && authoritativeCode !== "" && authoritativeCode !== "0" && (hasExplicitFailureText || effectiveStatusText !== "" && !SASAPAY_COMPLETED_STATUSES.has(effectiveStatusText) || parsed.paidFlag !== false)) {
    status = "failed";
  } else if (!isPendingText && (SASAPAY_COMPLETED_STATUSES.has(effectiveStatusText) || parsed.paidFlag === true || authoritativeCode === "0" && parsed.receiptNumber !== "")) {
    status = "completed";
  } else if (!hasNestedPayload && effectiveStatusText === "" && !isPendingText && responseCode !== "" && responseCode !== "0" && hasExplicitFailureText) {
    status = "failed";
  }
  return {
    status,
    merchantCode: parsed.merchantCode,
    referenceCandidates: parsed.referenceCandidates,
    receiptNumber: parsed.receiptNumber,
    amount: parsed.amount,
    currency: parsed.currency,
    resultCode: authoritativeCode || responseCode,
    resultDesc: isReversedFlag === true ? "SasaPay transaction was reversed." : parsed.resultDesc,
    statusText: effectiveStatusText,
    paidFlag: parsed.paidFlag
  };
}
function evaluateSasaPayVerification(input) {
  const qs = input.queryStatus;
  const expectedCurrency = String(input.expectedCurrency || "KES").trim().toUpperCase();
  const normalizedExpectedMerchants = new Set(
    input.expectedMerchantCodes.map((m) => String(m || "").trim()).filter(Boolean)
  );
  const expectedRefs = new Set(
    [input.expectedReference, ...input.expectedAliases || []].map((r) => String(r || "").trim()).filter(Boolean)
  );
  const notAlreadyCredited = !input.alreadyCredited && !input.receiptAlreadyUsed;
  const baseChecks = {
    providerConfirmed: qs.status === "completed",
    merchantMatches: normalizedExpectedMerchants.size === 0 || (qs.merchantCode !== "" ? normalizedExpectedMerchants.has(qs.merchantCode) : true),
    referenceMatches: qs.referenceCandidates.length === 0 || qs.referenceCandidates.some((ref) => expectedRefs.has(ref)),
    amountMatches: qs.amount !== void 0 && Number.isFinite(qs.amount) && Math.abs(qs.amount - input.expectedAmount) < 0.01,
    currencyMatches: qs.currency === "" ? true : qs.currency.toUpperCase() === expectedCurrency,
    receiptPresent: Boolean(qs.receiptNumber && qs.receiptNumber.trim().length > 0),
    notAlreadyCredited
  };
  if (input.alreadyCredited) {
    return {
      action: "duplicate",
      checks: baseChecks,
      failedChecks: ["notAlreadyCredited"],
      reason: "Transaction has already been credited.",
      receiptNumber: qs.receiptNumber,
      amount: qs.amount,
      currency: qs.currency || expectedCurrency,
      merchantCode: qs.merchantCode
    };
  }
  if (input.receiptAlreadyUsed) {
    return {
      action: "duplicate",
      checks: baseChecks,
      failedChecks: ["notAlreadyCredited"],
      reason: `Receipt ${qs.receiptNumber} was already applied to another deposit.`,
      receiptNumber: qs.receiptNumber,
      amount: qs.amount,
      currency: qs.currency || expectedCurrency,
      merchantCode: qs.merchantCode
    };
  }
  if (qs.status === "failed") {
    return {
      action: "fail",
      checks: baseChecks,
      failedChecks: ["providerConfirmed"],
      reason: qs.resultDesc || "SasaPay confirmed payment failure or cancellation.",
      receiptNumber: qs.receiptNumber,
      amount: qs.amount,
      currency: qs.currency || expectedCurrency,
      merchantCode: qs.merchantCode
    };
  }
  if (qs.status !== "completed") {
    return {
      action: "pending",
      checks: baseChecks,
      failedChecks: ["providerConfirmed"],
      reason: qs.resultDesc || "Payment is still awaiting confirmation from SasaPay.",
      receiptNumber: qs.receiptNumber,
      amount: qs.amount,
      currency: qs.currency || expectedCurrency,
      merchantCode: qs.merchantCode
    };
  }
  const failedChecks = [];
  if (!baseChecks.merchantMatches) failedChecks.push("merchantMatches");
  if (!baseChecks.referenceMatches) failedChecks.push("referenceMatches");
  if (!baseChecks.amountMatches) failedChecks.push("amountMatches");
  if (!baseChecks.currencyMatches) failedChecks.push("currencyMatches");
  if (!baseChecks.receiptPresent) failedChecks.push("receiptPresent");
  if (failedChecks.length > 0) {
    const reasons = [];
    if (!baseChecks.merchantMatches) {
      reasons.push(`Merchant code mismatch (received ${qs.merchantCode || "empty"}).`);
    }
    if (!baseChecks.referenceMatches) {
      reasons.push(
        `Transaction reference mismatch (received ${qs.referenceCandidates.join(", ") || "empty"}).`
      );
    }
    if (!baseChecks.amountMatches) {
      reasons.push(
        `Amount mismatch (expected ${input.expectedAmount.toFixed(2)}, received ${qs.amount !== void 0 ? qs.amount.toFixed(2) : "missing"}).`
      );
    }
    if (!baseChecks.currencyMatches) {
      reasons.push(
        `Currency mismatch (expected ${expectedCurrency}, received ${qs.currency || "missing"}).`
      );
    }
    if (!baseChecks.receiptPresent) {
      reasons.push("Missing provider transaction/receipt reference.");
    }
    const onlyMissingReceipt = failedChecks.length === 1 && failedChecks[0] === "receiptPresent";
    return {
      action: onlyMissingReceipt ? "pending" : "fail",
      checks: baseChecks,
      failedChecks,
      reason: reasons.join(" "),
      receiptNumber: qs.receiptNumber,
      amount: qs.amount,
      currency: qs.currency || expectedCurrency,
      merchantCode: qs.merchantCode
    };
  }
  return {
    action: "credit",
    checks: baseChecks,
    failedChecks: [],
    reason: qs.resultDesc || `SasaPay payment verified (${qs.receiptNumber}).`,
    receiptNumber: qs.receiptNumber,
    amount: qs.amount,
    currency: qs.currency || expectedCurrency,
    merchantCode: qs.merchantCode
  };
}
function constantTimeHexEqual(a, b) {
  const cleanA = String(a || "").trim().toLowerCase();
  const cleanB = String(b || "").trim().toLowerCase();
  if (!cleanA || !cleanB || cleanA.length !== cleanB.length) return false;
  if (!/^[0-9a-f]+$/.test(cleanA) || !/^[0-9a-f]+$/.test(cleanB)) return false;
  return crypto2.timingSafeEqual(Buffer.from(cleanA, "hex"), Buffer.from(cleanB, "hex"));
}
function verifySasaPayWebhookSignature(params) {
  const secret = String(params.dedicatedWebhookSecret || "").trim();
  const header = String(params.signatureHeader || "").trim();
  if (!secret) {
    return {
      configured: false,
      headerPresent: Boolean(header),
      valid: false,
      rejected: false,
      reason: "No dedicated webhook signing secret configured; relying on server-to-server verification."
    };
  }
  if (!header) {
    return {
      configured: true,
      headerPresent: false,
      valid: false,
      rejected: false,
      reason: "Signature header omitted by caller; verifying independently via SasaPay API."
    };
  }
  const buf = Buffer.isBuffer(params.rawPayload) ? params.rawPayload : Buffer.from(params.rawPayload || "", "utf8");
  const sha512 = crypto2.createHmac("sha512", secret).update(buf).digest("hex");
  const sha256 = crypto2.createHmac("sha256", secret).update(buf).digest("hex");
  const valid = constantTimeHexEqual(header, sha512) || constantTimeHexEqual(header, sha256);
  if (!valid) {
    return {
      configured: true,
      headerPresent: true,
      valid: false,
      rejected: true,
      reason: "Invalid webhook HMAC signature against dedicated webhook signing secret."
    };
  }
  return {
    configured: true,
    headerPresent: true,
    valid: true,
    rejected: false,
    reason: "Webhook HMAC signature verified."
  };
}
var DEFAULT_SASAPAY_B2C_PROVIDER_FEE_KES = 8;
var MERCHANT_FLOAT_ERROR_RE = /insufficient\s*balance|insufficient\s*funds|transaction\s*cost|sms\s*cost|collection\s*cost|merchant\s*(account|balance|float)|working\s*account|bulk\s*payment|utility\s*account|float|liquidity/i;
function isSasaPayMerchantFloatError(message) {
  return MERCHANT_FLOAT_ERROR_RE.test(String(message || ""));
}
function parseSasaPayBalanceResponse(rawInput) {
  if (!rawInput || typeof rawInput !== "object" || Array.isArray(rawInput)) {
    return null;
  }
  const root = rawInput;
  const dataRaw = root.data ?? root.Data ?? root;
  const data = dataRaw && typeof dataRaw === "object" && !Array.isArray(dataRaw) ? dataRaw : root;
  const currency = String(
    data.CurrencyCode ?? data.currencyCode ?? data.Currency ?? data.currency ?? "KES"
  ).trim().toUpperCase() || "KES";
  const accountsRaw = data.Accounts ?? data.accounts;
  const accounts = [];
  if (Array.isArray(accountsRaw)) {
    for (const item of accountsRaw) {
      if (!item || typeof item !== "object") continue;
      const rec = item;
      const label = String(rec.account_label ?? rec.AccountLabel ?? rec.label ?? rec.name ?? "").trim();
      const bal = parseNumericAmount(rec.account_balance ?? rec.AccountBalance ?? rec.balance ?? rec.amount);
      if (label && bal !== void 0) {
        accounts.push({ label, balance: Number(bal.toFixed(2)) });
      }
    }
  }
  let orgAccountBalance = parseNumericAmount(
    data.OrgAccountBalance ?? data.orgAccountBalance ?? data.AccountBalance ?? data.MerchantBalance ?? data.TotalBalance ?? data.AvailableBalance ?? data.Balance ?? root.OrgAccountBalance ?? root.AccountBalance ?? root.MerchantBalance ?? root.Balance
  );
  if (orgAccountBalance === void 0) {
    if (accounts.length > 0) {
      orgAccountBalance = accounts.reduce((sum, acc) => sum + acc.balance, 0);
    } else {
      return null;
    }
  }
  orgAccountBalance = Number(orgAccountBalance.toFixed(2));
  const payoutPriority = ["bulk payment", "utility account", "working account"];
  let primaryPayoutLabel = "Merchant Balance";
  let primaryPayoutBalance = orgAccountBalance;
  if (accounts.length > 0) {
    let highestFunded = null;
    for (const key of payoutPriority) {
      const match = accounts.find((a) => a.label.toLowerCase().includes(key));
      if (match && match.balance > 0) {
        primaryPayoutLabel = match.label;
        primaryPayoutBalance = match.balance;
        highestFunded = match;
        break;
      }
    }
    if (!highestFunded) {
      const maxAcc = accounts.reduce(
        (best, cur) => !best || cur.balance > best.balance ? cur : best,
        null
      );
      if (maxAcc && maxAcc.balance > 0) {
        primaryPayoutLabel = maxAcc.label;
        primaryPayoutBalance = maxAcc.balance;
      }
    }
  }
  return {
    ok: true,
    currency,
    orgAccountBalance,
    accounts,
    primaryPayoutBalance: Number(primaryPayoutBalance.toFixed(2)),
    primaryPayoutLabel,
    checkedAtIso: (/* @__PURE__ */ new Date()).toISOString()
  };
}
function evaluateSasaPayPayoutFloat(params) {
  const netPayout = Math.max(0, Number(params.netPayout) || 0);
  const estimatedProviderFee = Math.max(
    0,
    params.estimatedProviderFee !== void 0 ? Number(params.estimatedProviderFee) || 0 : DEFAULT_SASAPAY_B2C_PROVIDER_FEE_KES
  );
  const requiredTotal = Number((netPayout + estimatedProviderFee).toFixed(2));
  const maxSubAccount = params.balance.accounts.reduce(
    (max, acc) => acc.balance > max ? acc.balance : max,
    0
  );
  const availableBalance = Number(
    Math.max(params.balance.orgAccountBalance, maxSubAccount).toFixed(2)
  );
  const shortfall = Number(Math.max(0, requiredTotal - availableBalance).toFixed(2));
  const sufficient = availableBalance + 1e-3 >= requiredTotal;
  const currency = params.balance.currency || "KES";
  return {
    sufficient,
    availableBalance,
    netPayout: Number(netPayout.toFixed(2)),
    estimatedProviderFee: Number(estimatedProviderFee.toFixed(2)),
    requiredTotal,
    shortfall,
    reason: sufficient ? `Merchant balance (${currency} ${availableBalance.toFixed(2)}) covers payout ${currency} ${netPayout.toFixed(2)} + est. SasaPay charges ${currency} ${estimatedProviderFee.toFixed(2)}.` : `Insufficient SasaPay merchant balance: available ${currency} ${availableBalance.toFixed(2)}, need ~${currency} ${requiredTotal.toFixed(2)} (${netPayout.toFixed(2)} payout + ~${estimatedProviderFee.toFixed(2)} provider tx/SMS fee). Short by ${currency} ${shortfall.toFixed(2)}.`
  };
}

// serverFirebaseAdmin.ts
import fs3 from "fs";
import path3 from "path";
import { fileURLToPath } from "url";
var __filename = fileURLToPath(import.meta.url);
var __dirname = path3.dirname(__filename);
var PRIVATE_DIR = path3.resolve(__dirname, "private");
var SERVICE_ACCOUNT_FILENAME = "firebase-service-account.json";
var SERVICE_ACCOUNT_PATH = path3.resolve(PRIVATE_DIR, SERVICE_ACCOUNT_FILENAME);
var FIREBASE_ENV_FILENAME = "firebase-env.json";
var FIREBASE_ENV_PATH = path3.resolve(PRIVATE_DIR, FIREBASE_ENV_FILENAME);
var HTACCESS_PATH = path3.resolve(PRIVATE_DIR, ".htaccess");
var MAX_SERVICE_ACCOUNT_BYTES = 32 * 1024;
var configSet = false;
var sdkLoaded = false;
var sdkInitPromise = null;
var fieldValueRef = null;
var activeAuthSource = "none";
var currentConfig = {
  projectId: "",
  primaryDatabaseId: "",
  secondaryProjectId: "",
  secondaryDatabaseId: ""
};
var primaryDb = null;
var secondaryDb = null;
var serviceAccountDb = null;
var primaryAppName = "";
var secondaryAppName = "";
var serviceAccountAppName = "";
var serviceAccountProjectId = "";
function isPathInsidePrivateDir(targetPath) {
  const resolved = path3.resolve(targetPath);
  return resolved.startsWith(PRIVATE_DIR + path3.sep);
}
function ensurePrivateDirectoryProtected() {
  if (!fs3.existsSync(PRIVATE_DIR)) {
    fs3.mkdirSync(PRIVATE_DIR, { recursive: true, mode: 448 });
  }
  try {
    fs3.chmodSync(PRIVATE_DIR, 448);
  } catch {
  }
  if (isPathInsidePrivateDir(HTACCESS_PATH) && !fs3.existsSync(HTACCESS_PATH)) {
    const htaccess = [
      "# Block direct HTTP access to private server credentials",
      "<IfModule mod_authz_core.c>",
      "  Require all denied",
      "</IfModule>",
      "<IfModule !mod_authz_core.c>",
      "  Order allow,deny",
      "  Deny from all",
      "</IfModule>",
      ""
    ].join("\n");
    try {
      fs3.writeFileSync(HTACCESS_PATH, htaccess, { mode: 384 });
    } catch {
    }
  }
}
function validateServiceAccountJson(rawInput) {
  let obj = rawInput;
  if (typeof rawInput === "string") {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      return { ok: false, error: "Paste your Firebase service-account JSON or choose a .json file." };
    }
    if (Buffer.byteLength(trimmed, "utf8") > MAX_SERVICE_ACCOUNT_BYTES) {
      return { ok: false, error: "Service-account JSON file is too large (max 32 KB)." };
    }
    try {
      obj = JSON.parse(trimmed);
    } catch {
      return { ok: false, error: "Invalid JSON syntax. Re-export the key from Firebase Console \u2192 Service accounts." };
    }
  } else if (rawInput && typeof rawInput === "object") {
    const serialized = JSON.stringify(rawInput);
    if (Buffer.byteLength(serialized, "utf8") > MAX_SERVICE_ACCOUNT_BYTES) {
      return { ok: false, error: "Service-account JSON file is too large (max 32 KB)." };
    }
  } else {
    return { ok: false, error: "Provide a valid Firebase service-account JSON object." };
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    return { ok: false, error: "Service-account JSON must be a JSON object." };
  }
  const rec = obj;
  const type = String(rec.type || "").trim();
  const projectId = String(rec.project_id || "").trim();
  const clientEmail = String(rec.client_email || "").trim();
  const privateKey = String(rec.private_key || "").replace(/\\n/g, "\n").trim();
  const privateKeyId = String(rec.private_key_id || "").trim();
  if (type !== "service_account") {
    return { ok: false, error: 'Expected "type": "service_account" in the JSON file.' };
  }
  if (!/^[a-z0-9][a-z0-9-]{4,62}$/.test(projectId)) {
    return { ok: false, error: 'Missing or invalid "project_id" in service-account JSON.' };
  }
  if (!clientEmail.includes("@") || !clientEmail.includes(".iam.gserviceaccount.com")) {
    return {
      ok: false,
      error: 'Missing or invalid "client_email" (expected a *.iam.gserviceaccount.com address).'
    };
  }
  if (!privateKey.includes("-----BEGIN PRIVATE KEY-----") || !privateKey.includes("-----END PRIVATE KEY-----")) {
    return { ok: false, error: 'Missing or invalid PEM "private_key" in service-account JSON.' };
  }
  const sanitized = {
    type: "service_account",
    project_id: projectId,
    private_key: privateKey.endsWith("\n") ? privateKey : `${privateKey}
`,
    client_email: clientEmail,
    ...privateKeyId ? { private_key_id: privateKeyId.slice(0, 128) } : {},
    ...rec.client_id ? { client_id: String(rec.client_id).slice(0, 64) } : {},
    ...rec.auth_uri ? { auth_uri: String(rec.auth_uri).slice(0, 200) } : {},
    ...rec.token_uri ? { token_uri: String(rec.token_uri).slice(0, 200) } : {},
    ...rec.auth_provider_x509_cert_url ? { auth_provider_x509_cert_url: String(rec.auth_provider_x509_cert_url).slice(0, 200) } : {},
    ...rec.client_x509_cert_url ? { client_x509_cert_url: String(rec.client_x509_cert_url).slice(0, 240) } : {},
    ...rec.universe_domain ? { universe_domain: String(rec.universe_domain).slice(0, 120) } : {}
  };
  return { ok: true, data: sanitized };
}
function parseEnvServiceAccount(envValue) {
  const trimmed = String(envValue || "").trim();
  if (!trimmed) return null;
  const candidates = [trimmed];
  if (!trimmed.startsWith("{")) {
    try {
      const decoded = Buffer.from(trimmed, "base64").toString("utf8").trim();
      if (decoded.startsWith("{")) candidates.push(decoded);
    } catch {
    }
  }
  for (const candidate of candidates) {
    const validated = validateServiceAccountJson(candidate);
    if (validated.ok) return validated.data;
  }
  return null;
}
var SECONDARY_SERVICE_ACCOUNT_FILENAME = "firebase-secondary-service-account.json";
var SECONDARY_SERVICE_ACCOUNT_PATH = path3.resolve(PRIVATE_DIR, SECONDARY_SERVICE_ACCOUNT_FILENAME);
function readStoredServiceAccount() {
  try {
    if (isPathInsidePrivateDir(SERVICE_ACCOUNT_PATH) && fs3.existsSync(SERVICE_ACCOUNT_PATH)) {
      const raw = fs3.readFileSync(SERVICE_ACCOUNT_PATH, "utf8");
      const validated = validateServiceAccountJson(raw);
      if (validated.ok) {
        const stats = fs3.statSync(SERVICE_ACCOUNT_PATH);
        return {
          data: validated.data,
          updatedAtIso: stats.mtime.toISOString(),
          storageLabel: "private/firebase-service-account.json"
        };
      }
    }
  } catch {
  }
  const envSa = parseEnvServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT_JSON) || parseEnvServiceAccount(process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON);
  if (envSa) {
    return {
      data: envSa,
      updatedAtIso: "",
      storageLabel: process.env.FIREBASE_SERVICE_ACCOUNT_JSON ? "env:FIREBASE_SERVICE_ACCOUNT_JSON" : "env:GOOGLE_APPLICATION_CREDENTIALS_JSON"
    };
  }
  return null;
}
function readStoredSecondaryServiceAccount() {
  try {
    if (isPathInsidePrivateDir(SECONDARY_SERVICE_ACCOUNT_PATH) && fs3.existsSync(SECONDARY_SERVICE_ACCOUNT_PATH)) {
      const raw = fs3.readFileSync(SECONDARY_SERVICE_ACCOUNT_PATH, "utf8");
      const validated = validateServiceAccountJson(raw);
      if (validated.ok) {
        const stats = fs3.statSync(SECONDARY_SERVICE_ACCOUNT_PATH);
        return {
          data: validated.data,
          updatedAtIso: stats.mtime.toISOString(),
          storageLabel: "private/firebase-secondary-service-account.json"
        };
      }
    }
  } catch {
  }
  const envSa = parseEnvServiceAccount(process.env.FIREBASE_SECONDARY_SERVICE_ACCOUNT_JSON);
  if (envSa) {
    return {
      data: envSa,
      updatedAtIso: "",
      storageLabel: "env:FIREBASE_SECONDARY_SERVICE_ACCOUNT_JSON"
    };
  }
  return null;
}
function getSecondaryServiceAccountStatus() {
  const stored = readStoredSecondaryServiceAccount();
  if (stored) {
    return {
      configured: true,
      activeSource: "service_account",
      projectId: stored.data.project_id,
      clientEmail: stored.data.client_email,
      privateKeyId: stored.data.private_key_id || "",
      storageLabel: stored.storageLabel,
      updatedAtIso: stored.updatedAtIso
    };
  }
  return {
    configured: false,
    activeSource: secondaryDb ? "adc" : "none",
    projectId: currentConfig.secondaryProjectId || DEFAULT_SECONDARY_PROJECT_ID,
    clientEmail: "",
    privateKeyId: "",
    storageLabel: "private/firebase-secondary-service-account.json",
    updatedAtIso: ""
  };
}
function getServiceAccountStatus() {
  const stored = readStoredServiceAccount();
  if (stored) {
    return {
      configured: true,
      activeSource: "service_account",
      projectId: stored.data.project_id,
      clientEmail: stored.data.client_email,
      privateKeyId: stored.data.private_key_id || "",
      storageLabel: stored.storageLabel,
      updatedAtIso: stored.updatedAtIso
    };
  }
  return {
    configured: false,
    activeSource: primaryDb || secondaryDb ? "adc" : "none",
    projectId: currentConfig.projectId || "",
    clientEmail: "",
    privateKeyId: "",
    storageLabel: "private/firebase-service-account.json",
    updatedAtIso: ""
  };
}
async function saveServiceAccountJson(rawInput, target = "primary") {
  const validated = validateServiceAccountJson(rawInput);
  if (!validated.ok) {
    return validated;
  }
  const destFilename = target === "secondary" ? SECONDARY_SERVICE_ACCOUNT_FILENAME : SERVICE_ACCOUNT_FILENAME;
  const destPath = target === "secondary" ? SECONDARY_SERVICE_ACCOUNT_PATH : SERVICE_ACCOUNT_PATH;
  if (!isPathInsidePrivateDir(destPath)) {
    return { ok: false, error: "Invalid server credential path." };
  }
  ensurePrivateDirectoryProtected();
  const tempPath = path3.resolve(PRIVATE_DIR, `.${destFilename}.${process.pid}.tmp`);
  if (!isPathInsidePrivateDir(tempPath)) {
    return { ok: false, error: "Invalid temporary credential path." };
  }
  fs3.writeFileSync(tempPath, JSON.stringify(validated.data, null, 2), { mode: 384 });
  fs3.renameSync(tempPath, destPath);
  try {
    fs3.chmodSync(destPath, 384);
  } catch {
  }
  await reinitializeAdminSdk();
  return {
    ok: true,
    metadata: target === "secondary" ? getSecondaryServiceAccountStatus() : getServiceAccountStatus()
  };
}
async function deleteServiceAccountJson(target = "primary") {
  const destPath = target === "secondary" ? SECONDARY_SERVICE_ACCOUNT_PATH : SERVICE_ACCOUNT_PATH;
  if (isPathInsidePrivateDir(destPath) && fs3.existsSync(destPath)) {
    fs3.unlinkSync(destPath);
  }
  await reinitializeAdminSdk();
  return {
    ok: true,
    metadata: target === "secondary" ? getSecondaryServiceAccountStatus() : getServiceAccountStatus()
  };
}
function classifyFirestoreError(err) {
  const rawCode = err?.code;
  const msg = err instanceof Error ? err.message : String(err || "Unknown error");
  const lower = msg.toLowerCase();
  if (rawCode === 7 || rawCode === "7" || rawCode === "permission-denied" || lower.includes("permission_denied") || lower.includes("permission denied") || lower.includes("insufficient permissions") || lower.includes("missing or insufficient permissions")) {
    return {
      status: "permission_denied",
      message: activeAuthSource === "service_account" ? "Uploaded service account lacks Cloud Datastore User IAM role on this project." : "Upload a service-account JSON for your project or grant roles/datastore.user in IAM."
    };
  }
  if (lower.includes("timed out") || lower.includes("deadline_exceeded")) {
    return {
      status: "error",
      message: "Firestore check timed out. On deployed hosting, set FIREBASE_SERVICE_ACCOUNT_JSON (and FIREBASE_SECONDARY_SERVICE_ACCOUNT_JSON for the 2nd DB) or upload the service-account JSON here."
    };
  }
  return {
    status: "error",
    message: msg.slice(0, 140)
  };
}
var DEFAULT_PRIMARY_PROJECT_ID = "gen-lang-client-0944318272";
var DEFAULT_PRIMARY_DATABASE_ID = "ai-studio-8ca8d73f-d019-4a23-bafc-1364be878146";
var DEFAULT_SECONDARY_PROJECT_ID = "";
var DEFAULT_SECONDARY_DATABASE_ID = "";
function readStoredFirebaseEnv() {
  try {
    if (!isPathInsidePrivateDir(FIREBASE_ENV_PATH) || !fs3.existsSync(FIREBASE_ENV_PATH)) {
      return {};
    }
    const raw = JSON.parse(fs3.readFileSync(FIREBASE_ENV_PATH, "utf8"));
    return {
      projectId: typeof raw.projectId === "string" ? raw.projectId.trim() : void 0,
      databaseId: typeof raw.databaseId === "string" ? raw.databaseId.trim() : void 0,
      secondaryProjectId: typeof raw.secondaryProjectId === "string" ? raw.secondaryProjectId.trim() : void 0,
      secondaryDatabaseId: typeof raw.secondaryDatabaseId === "string" ? raw.secondaryDatabaseId.trim() : void 0,
      vapidKey: typeof raw.vapidKey === "string" ? raw.vapidKey.trim() : void 0,
      viteVapidKey: typeof raw.viteVapidKey === "string" ? raw.viteVapidKey.trim() : void 0,
      updatedAtIso: typeof raw.updatedAtIso === "string" ? raw.updatedAtIso : void 0
    };
  } catch {
    return {};
  }
}
function getStoredFirebaseEnvStatus() {
  const stored = readStoredFirebaseEnv();
  const primarySa = getServiceAccountStatus();
  const secondarySa = getSecondaryServiceAccountStatus();
  return {
    FIREBASE_PROJECT_ID: stored.projectId || currentConfig.projectId || process.env.FIREBASE_PROJECT_ID || DEFAULT_PRIMARY_PROJECT_ID,
    FIREBASE_DATABASE_ID: stored.databaseId || currentConfig.primaryDatabaseId || process.env.FIREBASE_DATABASE_ID || DEFAULT_PRIMARY_DATABASE_ID,
    FIREBASE_SECONDARY_PROJECT_ID: stored.secondaryProjectId || currentConfig.secondaryProjectId || process.env.FIREBASE_SECONDARY_PROJECT_ID || DEFAULT_SECONDARY_PROJECT_ID,
    FIREBASE_SECONDARY_DATABASE_ID: stored.secondaryDatabaseId || currentConfig.secondaryDatabaseId || process.env.FIREBASE_SECONDARY_DATABASE_ID || DEFAULT_SECONDARY_DATABASE_ID,
    FIREBASE_VAPID_KEY: stored.vapidKey || String(process.env.FIREBASE_VAPID_KEY || "").trim(),
    VITE_FIREBASE_VAPID_KEY: stored.viteVapidKey || String(process.env.VITE_FIREBASE_VAPID_KEY || "").trim(),
    FIREBASE_SERVICE_ACCOUNT_JSON_SET: primarySa.configured,
    FIREBASE_SECONDARY_SERVICE_ACCOUNT_JSON_SET: secondarySa.configured,
    updatedAtIso: stored.updatedAtIso || ""
  };
}
async function saveFirebaseEnvSettings(input) {
  const prev = readStoredFirebaseEnv();
  const cleanId = (v, fallback) => {
    if (v === void 0) return String(fallback || "").trim();
    return String(v).trim().replace(/^["'`]+|["'`]+$/g, "").slice(0, 140);
  };
  const next = {
    projectId: cleanId(input.FIREBASE_PROJECT_ID, prev.projectId),
    databaseId: cleanId(input.FIREBASE_DATABASE_ID, prev.databaseId),
    secondaryProjectId: cleanId(input.FIREBASE_SECONDARY_PROJECT_ID, prev.secondaryProjectId),
    secondaryDatabaseId: cleanId(input.FIREBASE_SECONDARY_DATABASE_ID, prev.secondaryDatabaseId),
    vapidKey: cleanId(input.FIREBASE_VAPID_KEY, prev.vapidKey),
    viteVapidKey: cleanId(input.VITE_FIREBASE_VAPID_KEY, prev.viteVapidKey),
    updatedAtIso: (/* @__PURE__ */ new Date()).toISOString()
  };
  if (next.projectId && !/^[a-z0-9][a-z0-9-]{3,64}$/.test(next.projectId)) {
    return { ok: false, error: "Invalid FIREBASE_PROJECT_ID format." };
  }
  if (next.secondaryProjectId && !/^[a-z0-9][a-z0-9-]{3,64}$/.test(next.secondaryProjectId)) {
    return { ok: false, error: "Invalid FIREBASE_SECONDARY_PROJECT_ID format." };
  }
  ensurePrivateDirectoryProtected();
  const tmpPath = path3.resolve(PRIVATE_DIR, `.${FIREBASE_ENV_FILENAME}.${process.pid}.tmp`);
  if (!isPathInsidePrivateDir(tmpPath) || !isPathInsidePrivateDir(FIREBASE_ENV_PATH)) {
    return { ok: false, error: "Invalid server environment config path." };
  }
  fs3.writeFileSync(tmpPath, JSON.stringify(next, null, 2), { mode: 384 });
  fs3.renameSync(tmpPath, FIREBASE_ENV_PATH);
  try {
    fs3.chmodSync(FIREBASE_ENV_PATH, 384);
  } catch {
  }
  currentConfig = {
    projectId: next.projectId || currentConfig.projectId || DEFAULT_PRIMARY_PROJECT_ID,
    primaryDatabaseId: next.databaseId || currentConfig.primaryDatabaseId || DEFAULT_PRIMARY_DATABASE_ID,
    secondaryProjectId: next.secondaryProjectId || currentConfig.secondaryProjectId || DEFAULT_SECONDARY_PROJECT_ID,
    secondaryDatabaseId: next.secondaryDatabaseId || currentConfig.secondaryDatabaseId || DEFAULT_SECONDARY_DATABASE_ID
  };
  await reinitializeAdminSdk();
  return { ok: true, env: getStoredFirebaseEnvStatus() };
}
function initDualFirebaseAdmin(cfg) {
  if (configSet) return;
  const storedEnv = readStoredFirebaseEnv();
  const projectId = String(storedEnv.projectId || cfg.projectId || DEFAULT_PRIMARY_PROJECT_ID).trim();
  const primaryDatabaseId = String(
    storedEnv.databaseId || cfg.primaryDatabaseId || DEFAULT_PRIMARY_DATABASE_ID
  ).trim();
  const envSecondaryDb = String(process.env.FIREBASE_SECONDARY_DATABASE_ID || "").trim();
  const envSecondaryProject = String(process.env.FIREBASE_SECONDARY_PROJECT_ID || "").trim();
  const cfgSecondaryDb = String(cfg.secondaryDatabaseId || "").trim();
  const cfgSecondaryProject = String(cfg.secondaryProjectId || "").trim();
  const secondaryDatabaseId = storedEnv.secondaryDatabaseId || cfgSecondaryDb || envSecondaryDb || DEFAULT_SECONDARY_DATABASE_ID;
  const secondaryProjectId = storedEnv.secondaryProjectId || cfgSecondaryProject || envSecondaryProject || (secondaryDatabaseId === DEFAULT_SECONDARY_DATABASE_ID ? DEFAULT_SECONDARY_PROJECT_ID : projectId);
  currentConfig = { projectId, primaryDatabaseId, secondaryProjectId, secondaryDatabaseId };
  configSet = true;
}
async function reinitializeAdminSdk() {
  sdkLoaded = false;
  sdkInitPromise = null;
  primaryDb = null;
  secondaryDb = null;
  serviceAccountDb = null;
  primaryAppName = "";
  secondaryAppName = "";
  serviceAccountAppName = "";
  serviceAccountProjectId = "";
  activeAuthSource = "none";
  try {
    const { deleteApp, getApps } = await import("firebase-admin/app");
    const existing = getApps().filter(
      (a) => a.name === "uploaded-sa-db" || a.name === "uploaded-secondary-sa-db" || a.name === "primary-db" || a.name === "secondary-db" || a.name === "sa-primary-db" || a.name === "sa-secondary-db"
    );
    await Promise.allSettled(existing.map((a) => deleteApp(a)));
  } catch {
  }
  await ensureAdminSdkInitialized();
}
async function ensureAdminSdkInitialized() {
  if (sdkLoaded) return;
  if (sdkInitPromise) return sdkInitPromise;
  sdkInitPromise = (async () => {
    const { projectId, primaryDatabaseId, secondaryProjectId, secondaryDatabaseId } = currentConfig;
    const storedSa = readStoredServiceAccount();
    const storedSecondarySa = readStoredSecondaryServiceAccount();
    try {
      const [{ cert, getApp, getApps, initializeApp }, { FieldValue, getFirestore }] = await Promise.all([
        import("firebase-admin/app"),
        import("firebase-admin/firestore")
      ]);
      fieldValueRef = FieldValue;
      if (storedSa) {
        const saData = storedSa.data;
        const saName = "uploaded-sa-db";
        const saApp = getApps().some((a) => a.name === saName) ? getApp(saName) : initializeApp(
          {
            credential: cert(saData),
            projectId: saData.project_id
          },
          saName
        );
        serviceAccountProjectId = saData.project_id;
        activeAuthSource = "service_account";
        if (saData.project_id === projectId) {
          primaryDb = primaryDatabaseId && primaryDatabaseId !== "(default)" ? getFirestore(saApp, primaryDatabaseId) : getFirestore(saApp);
          primaryAppName = saName;
          serviceAccountDb = primaryDb;
          serviceAccountAppName = saName;
        } else if (saData.project_id === secondaryProjectId) {
          secondaryDb = secondaryDatabaseId && secondaryDatabaseId !== "(default)" ? getFirestore(saApp, secondaryDatabaseId) : getFirestore(saApp);
          secondaryAppName = saName;
          serviceAccountDb = secondaryDb;
          serviceAccountAppName = saName;
        } else {
          serviceAccountDb = getFirestore(saApp);
          serviceAccountAppName = saName;
        }
      }
      if (storedSecondarySa && !secondaryDb) {
        const secData = storedSecondarySa.data;
        const secSaName = "uploaded-secondary-sa-db";
        const secSaApp = getApps().some((a) => a.name === secSaName) ? getApp(secSaName) : initializeApp(
          {
            credential: cert(secData),
            projectId: secData.project_id
          },
          secSaName
        );
        secondaryDb = secondaryDatabaseId && secondaryDatabaseId !== "(default)" ? getFirestore(secSaApp, secondaryDatabaseId) : getFirestore(secSaApp);
        secondaryAppName = secSaName;
      }
      const adcRuntimeAvailable = Boolean(
        process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.K_SERVICE || process.env.GOOGLE_CLOUD_PROJECT || process.env.GCLOUD_PROJECT || process.env.GAE_APPLICATION
      );
      if (adcRuntimeAvailable && projectId && projectId !== "remixed-project-id") {
        const primaryAdcName = "primary-db";
        const primaryApp = getApps().some((a) => a.name === primaryAdcName) ? getApp(primaryAdcName) : initializeApp({ projectId }, primaryAdcName);
        if (!primaryDb) {
          primaryDb = primaryDatabaseId && primaryDatabaseId !== "(default)" ? getFirestore(primaryApp, primaryDatabaseId) : getFirestore(primaryApp);
          primaryAppName = primaryAdcName;
          if (activeAuthSource === "none") activeAuthSource = "adc";
        }
        if (!secondaryDb && secondaryDatabaseId && (secondaryProjectId !== projectId || secondaryDatabaseId !== primaryDatabaseId)) {
          const secondaryAdcName = secondaryProjectId && secondaryProjectId !== projectId ? "secondary-db" : primaryAdcName;
          const secApp = secondaryAdcName === "secondary-db" ? getApps().some((a) => a.name === "secondary-db") ? getApp("secondary-db") : initializeApp({ projectId: secondaryProjectId }, "secondary-db") : primaryApp;
          secondaryDb = secondaryDatabaseId === "(default)" ? getFirestore(secApp) : getFirestore(secApp, secondaryDatabaseId);
          secondaryAppName = secondaryAdcName;
        }
      }
    } catch {
      if (!serviceAccountDb) {
        primaryDb = null;
        secondaryDb = null;
        primaryAppName = "";
        secondaryAppName = "";
        activeAuthSource = "none";
      }
    } finally {
      sdkLoaded = true;
    }
  })();
  return sdkInitPromise;
}
function getAdminDbEntries() {
  const list = [];
  if (primaryDb) {
    list.push({
      label: "primary",
      databaseId: currentConfig.primaryDatabaseId || "(default)",
      db: primaryDb
    });
  }
  if (secondaryDb) {
    list.push({
      label: "secondary",
      databaseId: currentConfig.secondaryDatabaseId || "(default)",
      db: secondaryDb
    });
  }
  if (serviceAccountDb && serviceAccountDb !== primaryDb && serviceAccountDb !== secondaryDb) {
    list.push({
      label: "service_account",
      databaseId: "(default)",
      db: serviceAccountDb
    });
  }
  return list;
}
async function getPrimaryAdminApp() {
  await ensureAdminSdkInitialized();
  if (!primaryAppName) return null;
  try {
    const { getApp, getApps } = await import("firebase-admin/app");
    if (getApps().some((a) => a.name === primaryAppName)) {
      return getApp(primaryAppName);
    }
    return null;
  } catch {
    return null;
  }
}
async function getPrimaryAdminDb() {
  await ensureAdminSdkInitialized();
  return primaryDb;
}
function getPrimaryCredentialSource() {
  const saMeta = getServiceAccountStatus();
  if (saMeta.configured && serviceAccountProjectId && saMeta.projectId === currentConfig.projectId) {
    return "service_account";
  }
  return primaryDb ? "adc" : "none";
}
function getPrimaryProjectInfo() {
  return {
    projectId: currentConfig.projectId || DEFAULT_PRIMARY_PROJECT_ID,
    databaseId: currentConfig.primaryDatabaseId || DEFAULT_PRIMARY_DATABASE_ID,
    appName: primaryAppName || "uninitialized",
    credentialSource: getPrimaryCredentialSource()
  };
}
function withTimeout(promise, ms, label) {
  let timer;
  return new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
    promise.then(
      (val) => {
        if (timer) clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        if (timer) clearTimeout(timer);
        reject(err);
      }
    );
  });
}
async function checkAdminDatabaseAccess() {
  await ensureAdminSdkInitialized();
  const probe = async (db, targetProjectId, databaseId) => {
    if (!db) {
      return {
        projectId: targetProjectId,
        databaseId,
        configured: false,
        status: "not_configured"
      };
    }
    try {
      await withTimeout(db.collection("siteConfig").doc("public").get(), 1e4, "Firestore check");
      return {
        projectId: targetProjectId,
        databaseId: databaseId || "(default)",
        configured: true,
        status: "ok"
      };
    } catch (err) {
      const classified = classifyFirestoreError(err);
      return {
        projectId: targetProjectId,
        databaseId: databaseId || "(default)",
        configured: true,
        status: classified.status,
        message: classified.message
      };
    }
  };
  const [primary, secondary, saProbe] = await Promise.all([
    probe(primaryDb, currentConfig.projectId, currentConfig.primaryDatabaseId || "(default)"),
    probe(
      secondaryDb,
      currentConfig.secondaryProjectId || currentConfig.projectId,
      currentConfig.secondaryDatabaseId
    ),
    serviceAccountDb && serviceAccountDb !== primaryDb && serviceAccountDb !== secondaryDb ? probe(serviceAccountDb, serviceAccountProjectId, "(default)") : Promise.resolve(void 0)
  ]);
  return {
    projectId: currentConfig.projectId,
    primary,
    secondary,
    serviceAccount: getServiceAccountStatus(),
    ...saProbe ? { serviceAccountDbStatus: saProbe } : {}
  };
}
function classifyDiagnosticError(err) {
  const errObj = err;
  const rawCode = errObj?.code ?? null;
  const message = err instanceof Error ? err.message : String(err || "Unknown error");
  const details = typeof errObj?.details === "string" ? errObj.details : "";
  const lower = `${String(rawCode ?? "")} ${details} ${message}`.toLowerCase();
  if (rawCode === 7 || rawCode === "7" || rawCode === "permission-denied" || lower.includes("permission_denied") || lower.includes("permission denied") || lower.includes("insufficient permissions")) {
    return { status: "permission_denied", code: rawCode, details, message: message.slice(0, 320) };
  }
  if (rawCode === 16 || rawCode === "16" || rawCode === "unauthenticated" || lower.includes("unauthenticated") || lower.includes("could not load the default credentials")) {
    return { status: "unauthenticated", code: rawCode, details, message: message.slice(0, 320) };
  }
  if (rawCode === 5 || rawCode === "5" || rawCode === "not-found" || lower.includes("not_found")) {
    return { status: "not_found", code: rawCode, details, message: message.slice(0, 320) };
  }
  if (rawCode === 14 || rawCode === "14" || rawCode === "unavailable" || lower.includes("unavailable")) {
    return { status: "unavailable", code: rawCode, details, message: message.slice(0, 320) };
  }
  if (rawCode === 4 || rawCode === "4" || rawCode === "deadline-exceeded" || lower.includes("deadline_exceeded") || lower.includes("timed out")) {
    return { status: "deadline_exceeded", code: rawCode, details, message: message.slice(0, 320) };
  }
  return { status: "error", code: rawCode, details, message: message.slice(0, 320) };
}
async function diagnoseFirestoreConnections() {
  await ensureAdminSdkInitialized();
  const saMeta = getServiceAccountStatus();
  const secSaMeta = getSecondaryServiceAccountStatus();
  const resolveCredSourceForTarget = (role, targetProjectId) => {
    if (role === "service_account") return "service_account";
    if (role === "secondary" && (secondaryAppName === "uploaded-secondary-sa-db" || secSaMeta.configured)) {
      return "service_account";
    }
    if (saMeta.configured && serviceAccountProjectId && saMeta.projectId === targetProjectId) {
      return "service_account";
    }
    return primaryDb || secondaryDb ? "adc" : "none";
  };
  const runReadOnlyProbe = async (role, appName, db, targetProjectId, databaseId) => {
    const cleanDbId = databaseId || "(default)";
    const collectionPath = "siteConfig/public";
    const credentialSource = resolveCredSourceForTarget(role, targetProjectId);
    if (!db) {
      return {
        role,
        appName: appName || "uninitialized",
        projectId: targetProjectId,
        databaseId: cleanDbId,
        collectionPath,
        sdk: "firebase-admin",
        credentialSource: "none",
        configured: false,
        status: "not_configured",
        code: null,
        details: "",
        message: "Database credentials not configured. On Render, set FIREBASE_SERVICE_ACCOUNT_JSON (raw JSON or base64) or upload a service-account JSON in Admin Studio.",
        latencyMs: 0
      };
    }
    const startedAt = Date.now();
    try {
      const snap = await withTimeout(
        db.collection("siteConfig").doc("public").get(),
        1e4,
        "Firestore read-only probe"
      );
      return {
        role,
        appName: appName || "unknown",
        projectId: targetProjectId,
        databaseId: cleanDbId,
        collectionPath,
        sdk: "firebase-admin",
        credentialSource,
        configured: true,
        status: "ok",
        docExists: snap.exists,
        code: 0,
        details: "",
        message: snap.exists ? "Read succeeded (document exists)." : "Read succeeded (document not yet created).",
        latencyMs: Date.now() - startedAt
      };
    } catch (err) {
      const classified = classifyDiagnosticError(err);
      return {
        role,
        appName: appName || "unknown",
        projectId: targetProjectId,
        databaseId: cleanDbId,
        collectionPath,
        sdk: "firebase-admin",
        credentialSource,
        configured: true,
        status: classified.status,
        code: classified.code,
        details: classified.details,
        message: classified.message,
        latencyMs: Date.now() - startedAt
      };
    }
  };
  const [primary, secondary, serviceAccountDbResult] = await Promise.all([
    runReadOnlyProbe(
      "primary",
      primaryAppName,
      primaryDb,
      currentConfig.projectId,
      currentConfig.primaryDatabaseId || "(default)"
    ),
    runReadOnlyProbe(
      "secondary",
      secondaryAppName,
      secondaryDb,
      currentConfig.secondaryProjectId || currentConfig.projectId,
      currentConfig.secondaryDatabaseId || "(default)"
    ),
    serviceAccountDb && serviceAccountDb !== primaryDb && serviceAccountDb !== secondaryDb ? runReadOnlyProbe(
      "service_account",
      serviceAccountAppName,
      serviceAccountDb,
      serviceAccountProjectId,
      "(default)"
    ) : Promise.resolve(void 0)
  ]);
  return {
    checkedAtIso: (/* @__PURE__ */ new Date()).toISOString(),
    readOnly: true,
    credentialSource: activeAuthSource,
    serviceAccount: saMeta,
    primary,
    secondary,
    ...serviceAccountDbResult ? { serviceAccountDb: serviceAccountDbResult } : {}
  };
}
async function mirrorAdminDocSet(collectionPath, docId, data) {
  await ensureAdminSdkInitialized();
  const targets = getAdminDbEntries();
  if (targets.length === 0 || !fieldValueRef) return { mirroredCount: 0 };
  const payload = {
    ...data,
    updatedAt: fieldValueRef.serverTimestamp()
  };
  const results = await Promise.allSettled(
    targets.map(
      (t) => withTimeout(
        t.db.collection(collectionPath).doc(docId).set(payload, { merge: true }),
        5e3,
        "Firestore mirror"
      )
    )
  );
  let mirroredCount = 0;
  for (const r of results) {
    if (r.status === "fulfilled") mirroredCount += 1;
  }
  return { mirroredCount };
}
async function mirrorAdminDocDelete(collectionPath, docId) {
  await ensureAdminSdkInitialized();
  const targets = getAdminDbEntries();
  if (targets.length === 0) return { deletedCount: 0 };
  const results = await Promise.allSettled(
    targets.map(
      (t) => withTimeout(
        t.db.collection(collectionPath).doc(docId).delete(),
        5e3,
        "Firestore delete mirror"
      )
    )
  );
  let deletedCount = 0;
  for (const r of results) {
    if (r.status === "fulfilled") deletedCount += 1;
  }
  return { deletedCount };
}
async function readAdminDoc(collectionPath, docId) {
  await ensureAdminSdkInitialized();
  const targets = getAdminDbEntries();
  for (const t of targets) {
    try {
      const snap = await withTimeout(
        t.db.collection(collectionPath).doc(docId).get(),
        3e3,
        "Firestore read"
      );
      if (snap.exists) {
        return snap.data();
      }
    } catch {
    }
  }
  return null;
}
async function creditDepositTransactionAdmin(params) {
  await ensureAdminSdkInitialized();
  const targets = getAdminDbEntries();
  if (targets.length === 0 || !fieldValueRef || !params.uid || !params.reference || !(params.amount > 0)) {
    return {
      creditedCount: 0,
      lastError: targets.length === 0 ? "Firestore Admin credentials not configured on server (set FIREBASE_SERVICE_ACCOUNT_JSON)." : "Missing required deposit credit parameters."
    };
  }
  const FieldValue = fieldValueRef;
  const safeRef = params.reference.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 60);
  const txId = `tx_dep_${safeRef}`;
  const nowLabel = (/* @__PURE__ */ new Date()).toLocaleTimeString("en-KE", {
    timeZone: "Africa/Nairobi",
    hour: "2-digit",
    minute: "2-digit"
  });
  const displayRef = (params.receiptNumber ? `Deposit ${params.receiptNumber}${params.phone ? ` (${params.phone})` : ""}` : `Deposit ${params.reference}${params.phone ? ` (${params.phone})` : ""}`).slice(0, 140);
  const results = await Promise.allSettled(
    targets.map(async ({ db }) => {
      const userRef = db.collection("users").doc(params.uid);
      const txRef = userRef.collection("transactions").doc(txId);
      const ledgerRef = db.collection("paymentLedger").doc(safeRef);
      await withTimeout(
        db.runTransaction(async (tx) => {
          const [userSnap, existingTxSnap] = await Promise.all([tx.get(userRef), tx.get(txRef)]);
          if (existingTxSnap.exists) return;
          if (userSnap.exists) {
            const curBal = Number(userSnap.data()?.balance || 0);
            const nextBal = Math.min(5e7, Number((curBal + params.amount).toFixed(2)));
            tx.update(userRef, {
              balance: nextBal,
              updatedAt: FieldValue.serverTimestamp()
            });
          }
          tx.set(txRef, {
            id: txId,
            userId: params.uid,
            type: "deposit",
            amount: Number(params.amount.toFixed(2)),
            currency: params.currency || "KES",
            countryCode: params.countryCode || "KE",
            reference: displayRef,
            phone: params.phone || "",
            providerMode: params.providerMode,
            ...params.checkoutRequestId ? { checkoutRequestId: params.checkoutRequestId } : {},
            status: "completed",
            timestamp: nowLabel,
            createdAt: FieldValue.serverTimestamp()
          });
          tx.set(
            ledgerRef,
            {
              reference: params.reference,
              receiptNumber: params.receiptNumber || "",
              userId: params.uid,
              type: "deposit",
              amount: Number(params.amount.toFixed(2)),
              currency: params.currency || "KES",
              countryCode: params.countryCode || "KE",
              phone: params.phone || "",
              providerMode: params.providerMode,
              status: "completed",
              updatedAt: FieldValue.serverTimestamp()
            },
            { merge: true }
          );
        }),
        5e3,
        "Firestore deposit credit"
      );
    })
  );
  let creditedCount = 0;
  let lastError;
  for (const r of results) {
    if (r.status === "fulfilled") creditedCount += 1;
    else {
      lastError = r.reason instanceof Error ? r.reason.message : String(r.reason || "Firestore write failed");
    }
  }
  return { creditedCount, ...creditedCount === 0 && lastError ? { lastError } : {} };
}

// serverPushService.ts
import crypto3 from "crypto";
import fs4 from "fs";
import path4 from "path";
import { fileURLToPath as fileURLToPath2 } from "url";
var __filename2 = fileURLToPath2(import.meta.url);
var __dirname2 = path4.dirname(__filename2);
var PUSH_PROJECT_ID = "gen-lang-client-0944318272";
var PUSH_SENDER_ID = "1007381340996";
var PUSH_DOMAIN = "https://swaribet.shop";
var ALL_PUSH_CATEGORIES = [
  "welcome",
  "deposits",
  "bets",
  "account",
  "announcements"
];
var DATA_DIR = path4.resolve(__dirname2, ".data");
var STORE_PATH = path4.resolve(DATA_DIR, "push_store.json");
var MAX_HISTORY_ITEMS = 120;
var MAX_ERROR_ITEMS = 150;
var MAX_FCM_MULTICAST_BATCH = 500;
var NEW_USER_WELCOME_WINDOW_MS = 24 * 60 * 60 * 1e3;
var DEFAULT_PREFERENCES = {
  welcome: true,
  deposits: true,
  bets: true,
  account: true,
  announcements: true
};
var localStore = {
  settings: {
    vapidPublicKey: String(process.env.FIREBASE_VAPID_KEY || process.env.VITE_FIREBASE_VAPID_KEY || "").trim(),
    categories: { ...DEFAULT_PREFERENCES },
    updatedAtIso: (/* @__PURE__ */ new Date()).toISOString()
  },
  devices: {},
  history: [],
  errors: [],
  idempotency: {}
};
var storeLoaded = false;
function ensureDataDir() {
  if (!fs4.existsSync(DATA_DIR)) {
    fs4.mkdirSync(DATA_DIR, { recursive: true, mode: 448 });
  }
}
function loadLocalStore() {
  if (storeLoaded) return localStore;
  storeLoaded = true;
  try {
    if (fs4.existsSync(STORE_PATH)) {
      const parsed = JSON.parse(fs4.readFileSync(STORE_PATH, "utf8"));
      const envVapid = String(process.env.FIREBASE_VAPID_KEY || process.env.VITE_FIREBASE_VAPID_KEY || "").trim();
      localStore = {
        settings: {
          vapidPublicKey: String(parsed.settings?.vapidPublicKey || envVapid || "").trim(),
          categories: normalizePreferences(parsed.settings?.categories),
          updatedAtIso: String(parsed.settings?.updatedAtIso || (/* @__PURE__ */ new Date()).toISOString())
        },
        devices: parsed.devices && typeof parsed.devices === "object" ? parsed.devices : {},
        history: Array.isArray(parsed.history) ? parsed.history.slice(0, MAX_HISTORY_ITEMS) : [],
        errors: Array.isArray(parsed.errors) ? parsed.errors.slice(0, MAX_ERROR_ITEMS) : [],
        idempotency: parsed.idempotency && typeof parsed.idempotency === "object" ? parsed.idempotency : {}
      };
    }
  } catch {
  }
  return localStore;
}
function persistLocalStore() {
  try {
    ensureDataDir();
    const tmpPath = `${STORE_PATH}.${process.pid}.tmp`;
    fs4.writeFileSync(tmpPath, JSON.stringify(localStore, null, 2), { mode: 384 });
    fs4.renameSync(tmpPath, STORE_PATH);
  } catch {
  }
}
function hashPushToken(token) {
  return crypto3.createHash("sha256").update(token).digest("hex");
}
function maskTokenSuffix(token) {
  const clean = String(token || "").trim();
  if (clean.length <= 6) return "\u2022\u2022\u2022\u2022\u2022\u2022";
  return `\u2026${clean.slice(-6)}`;
}
function isValidFcmTokenFormat(token) {
  const clean = String(token || "").trim();
  return clean.length >= 60 && clean.length <= 4096 && !/\s/.test(clean);
}
function normalizeVapidPublicKey(raw) {
  let clean = String(raw || "").trim();
  if (!clean) return "";
  if (clean.startsWith("{") && clean.endsWith("}")) {
    try {
      const parsed = JSON.parse(clean);
      const extracted = parsed.vapidPublicKey || parsed.publicKey || parsed.keyPair || parsed.vapidKey || "";
      if (typeof extracted === "string") {
        clean = extracted.trim();
      }
    } catch {
    }
  }
  clean = clean.replace(/^(?:firebase_)?(?:vite_)?vapid(?:_public)?_key\s*[:=]\s*/i, "").replace(/^(?:web\s*push\s*)?(?:certificate\s*)?(?:key\s*pair|public\s*key)\s*[:=]\s*/i, "").trim();
  clean = clean.replace(/^["'`]+|["'`]+$/g, "").trim();
  clean = clean.replace(/\s+/g, "");
  clean = clean.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  return clean;
}
function getVapidValidationError(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return null;
  if (/BEGIN\s+(?:EC\s+)?PRIVATE\s+KEY|private_key/i.test(trimmed)) {
    return "That looks like a private key. Paste only the public Web Push certificate Key pair from Firebase Console \u2192 Project Settings \u2192 Cloud Messaging.";
  }
  const normalized = normalizeVapidPublicKey(trimmed);
  if (!/^[A-Za-z0-9_-]+$/.test(normalized)) {
    return "Invalid VAPID public key characters. Copy the Key pair string from Firebase Console \u2192 Project Settings \u2192 Cloud Messaging \u2192 Web Push certificates.";
  }
  try {
    const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
    const decoded = Buffer.from(padded.replace(/-/g, "+").replace(/_/g, "/"), "base64");
    if (decoded.length === 65 && decoded[0] === 4) {
      return null;
    }
    if (decoded.length === 32) {
      return "That looks like a 32-byte private key instead of the 65-byte public Key pair. Copy the Key pair column from Firebase Console \u2192 Cloud Messaging \u2192 Web Push certificates.";
    }
  } catch {
  }
  if (normalized.length >= 70 && normalized.length <= 130) {
    return null;
  }
  return `Invalid VAPID public key length (${normalized.length} chars; expected ~87 chars starting with "B"). Copy the full Key pair from Firebase Console \u2192 Project Settings \u2192 Cloud Messaging \u2192 Web Push certificates.`;
}
function normalizeCategory(raw) {
  const val = String(raw || "").toLowerCase().trim();
  if (val === "welcome" || val === "deposits" || val === "bets" || val === "account" || val === "announcements") {
    return val;
  }
  return "announcements";
}
function normalizePreferences(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    welcome: src.welcome !== false,
    deposits: src.deposits !== false,
    bets: src.bets !== false,
    account: src.account !== false,
    announcements: src.announcements !== false
  };
}
function sanitizeEventId(raw) {
  const clean = String(raw || "").trim().replace(/[^a-zA-Z0-9._:-]/g, "_").slice(0, 120);
  return clean || `evt_${Date.now()}_${crypto3.randomBytes(4).toString("hex")}`;
}
function sanitizePushUrl(rawUrl) {
  const val = String(rawUrl || "/").trim();
  if (!val) return "/";
  if (val.startsWith("/") && !val.startsWith("//")) {
    return val.slice(0, 220);
  }
  try {
    const parsed = new URL(val);
    const appUrl = String(process.env.APP_URL || "").trim();
    const allowedOrigins = /* @__PURE__ */ new Set([PUSH_DOMAIN, "https://www.swaribet.shop"]);
    if (appUrl) {
      try {
        allowedOrigins.add(new URL(appUrl).origin);
      } catch {
      }
    }
    if (allowedOrigins.has(parsed.origin)) {
      return `${parsed.pathname}${parsed.search}${parsed.hash}`.slice(0, 220) || "/";
    }
  } catch {
  }
  return "/";
}
function detectPlatform(userAgent) {
  const ua = userAgent.toLowerCase();
  if (ua.includes("android")) return "Android";
  if (ua.includes("iphone") || ua.includes("ipad") || ua.includes("ipod")) return "iOS";
  if (ua.includes("windows")) return "Windows";
  if (ua.includes("mac os") || ua.includes("macintosh")) return "macOS";
  if (ua.includes("linux")) return "Linux";
  return "Web";
}
function isInvalidTokenErrorCode(code) {
  const normalized = String(code || "").toLowerCase();
  return normalized.includes("registration-token-not-registered") || normalized.includes("invalid-registration-token") || normalized.includes("mismatched-credential") || normalized === "unregistered" || normalized === "messaging/invalid-argument";
}
function sanitizeErrorMessage(raw) {
  return String(raw || "Unknown FCM delivery error").replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]").replace(/private_key[^\n]*/gi, "[REDACTED]").slice(0, 240);
}
var activeIconResolver = () => `${PUSH_DOMAIN}/api/app-icon.png?size=192`;
function setPushIconResolver(fn) {
  activeIconResolver = fn;
}
function resolveNotificationIcon() {
  try {
    const resolved = String(activeIconResolver() || "").trim();
    if (resolved.startsWith("https://") || resolved.startsWith("http://")) {
      return resolved;
    }
    if (resolved.startsWith("/")) {
      return `${PUSH_DOMAIN}${resolved}`;
    }
  } catch {
  }
  return `${PUSH_DOMAIN}/api/app-icon.png?size=192`;
}
function resolveAbsoluteClickUrl(safeRelativeUrl) {
  if (safeRelativeUrl.startsWith("https://") || safeRelativeUrl.startsWith("http://")) {
    return safeRelativeUrl;
  }
  return `${PUSH_DOMAIN}${safeRelativeUrl.startsWith("/") ? "" : "/"}${safeRelativeUrl}`;
}
async function getPushConfig() {
  loadLocalStore();
  try {
    const db = await getPrimaryAdminDb();
    if (db) {
      const snap = await db.collection("pushConfig").doc("settings").get();
      if (snap.exists) {
        const data = snap.data();
        const envVapid = normalizeVapidPublicKey(
          String(process.env.FIREBASE_VAPID_KEY || process.env.VITE_FIREBASE_VAPID_KEY || "")
        );
        localStore.settings = {
          vapidPublicKey: normalizeVapidPublicKey(
            String(data.vapidPublicKey ?? localStore.settings.vapidPublicKey ?? envVapid)
          ),
          categories: normalizePreferences(data.categories ?? localStore.settings.categories),
          updatedAtIso: String(data.updatedAtIso || localStore.settings.updatedAtIso)
        };
        persistLocalStore();
      }
    }
  } catch {
  }
  return localStore.settings;
}
async function savePushConfig(input) {
  const current = await getPushConfig();
  const rawNextVapid = input.vapidPublicKey !== void 0 ? String(input.vapidPublicKey) : current.vapidPublicKey;
  const vapidErr = getVapidValidationError(rawNextVapid);
  if (vapidErr) {
    return {
      ok: false,
      error: vapidErr
    };
  }
  const nextVapid = normalizeVapidPublicKey(rawNextVapid);
  const nextSettings = {
    vapidPublicKey: nextVapid,
    categories: input.categories ? normalizePreferences({ ...current.categories, ...input.categories }) : current.categories,
    updatedAtIso: (/* @__PURE__ */ new Date()).toISOString()
  };
  localStore.settings = nextSettings;
  persistLocalStore();
  try {
    const db = await getPrimaryAdminDb();
    if (db) {
      await db.collection("pushConfig").doc("settings").set(nextSettings, { merge: true });
    }
  } catch {
  }
  return { ok: true, settings: nextSettings };
}
async function claimIdempotencyKey(eventId, category) {
  loadLocalStore();
  if (localStore.idempotency[eventId]) {
    return false;
  }
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  try {
    const db = await getPrimaryAdminDb();
    if (db) {
      try {
        await db.collection("pushIdempotency").doc(eventId).create({
          eventId,
          category,
          status: "claimed",
          createdAtIso: nowIso
        });
      } catch (err) {
        const code = err?.code;
        const msg = String(err?.message || "").toLowerCase();
        if (code === 6 || code === "6" || code === "already-exists" || msg.includes("already exists")) {
          localStore.idempotency[eventId] = { eventId, createdAtIso: nowIso, status: "duplicate" };
          persistLocalStore();
          return false;
        }
      }
    }
  } catch {
  }
  localStore.idempotency[eventId] = { eventId, createdAtIso: nowIso, status: "claimed" };
  persistLocalStore();
  return true;
}
async function updateIdempotencyStatus(eventId, status) {
  const existing = localStore.idempotency[eventId];
  if (existing) {
    existing.status = status;
    persistLocalStore();
  }
  try {
    const db = await getPrimaryAdminDb();
    if (db) {
      await db.collection("pushIdempotency").doc(eventId).set(
        { status, updatedAtIso: (/* @__PURE__ */ new Date()).toISOString() },
        { merge: true }
      );
    }
  } catch {
  }
}
async function recordPushHistory(entry) {
  loadLocalStore();
  localStore.history = [
    entry,
    ...localStore.history.filter((h) => h.eventId !== entry.eventId)
  ].slice(0, MAX_HISTORY_ITEMS);
  persistLocalStore();
  try {
    const db = await getPrimaryAdminDb();
    if (db) {
      await db.collection("pushHistory").doc(entry.eventId).set(entry, { merge: true });
    }
  } catch {
  }
}
async function recordPushError(errEntry) {
  loadLocalStore();
  localStore.errors = [errEntry, ...localStore.errors].slice(0, MAX_ERROR_ITEMS);
  persistLocalStore();
  try {
    const db = await getPrimaryAdminDb();
    if (db) {
      await db.collection("pushErrors").doc(errEntry.id).set(errEntry);
    }
  } catch {
  }
}
async function deleteDeviceByHash(tokenHash) {
  loadLocalStore();
  delete localStore.devices[tokenHash];
  persistLocalStore();
  try {
    const db = await getPrimaryAdminDb();
    if (db) {
      await db.collection("pushDevices").doc(tokenHash).delete();
    }
  } catch {
  }
}
async function loadAllDevices() {
  loadLocalStore();
  const byHash = /* @__PURE__ */ new Map();
  for (const rec of Object.values(localStore.devices)) {
    byHash.set(rec.tokenHash, rec);
  }
  try {
    const db = await getPrimaryAdminDb();
    if (db) {
      const snap = await db.collection("pushDevices").limit(1e3).get();
      for (const docSnap of snap.docs) {
        const rec = docSnap.data();
        if (rec && rec.tokenHash && rec.token && rec.uid) {
          byHash.set(rec.tokenHash, rec);
          localStore.devices[rec.tokenHash] = rec;
        }
      }
      persistLocalStore();
    }
  } catch {
  }
  return Array.from(byHash.values());
}
async function listRegisteredPushDevices() {
  return loadAllDevices();
}
async function registerDeviceToken(params) {
  const token = String(params.token || "").trim();
  if (!isValidFcmTokenFormat(token)) {
    return { ok: false, error: "Invalid FCM registration token format." };
  }
  const uid = String(params.uid || "").trim();
  if (!uid) {
    return { ok: false, error: "Authentication required to register a push device." };
  }
  loadLocalStore();
  const tokenHash = hashPushToken(token);
  const existing = localStore.devices[tokenHash];
  const isNewDevice = !existing || existing.uid !== uid;
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const ua = String(params.userAgent || "").slice(0, 260);
  const platform = detectPlatform(ua);
  const label = String(params.deviceLabel || `${platform} Browser`).trim().slice(0, 64);
  const preferences = normalizePreferences(
    params.preferences ? { ...existing?.preferences || DEFAULT_PREFERENCES, ...params.preferences } : existing?.preferences || DEFAULT_PREFERENCES
  );
  const record = {
    tokenHash,
    tokenSuffix: maskTokenSuffix(token),
    uid,
    token,
    email: String(params.email || existing?.email || "").slice(0, 140),
    displayName: String(params.displayName || existing?.displayName || "").slice(0, 100),
    platform,
    deviceLabel: label,
    userAgent: ua,
    enabled: true,
    preferences,
    createdAtIso: existing?.uid === uid && existing.createdAtIso ? existing.createdAtIso : nowIso,
    updatedAtIso: nowIso,
    lastSeenIso: nowIso,
    invalidCount: 0
  };
  localStore.devices[tokenHash] = record;
  persistLocalStore();
  try {
    const db = await getPrimaryAdminDb();
    if (db) {
      await db.collection("pushDevices").doc(tokenHash).set(record, { merge: true });
    }
  } catch {
  }
  let welcomeTriggered = false;
  let welcomeStatus;
  try {
    const app = await getPrimaryAdminApp();
    if (app && preferences.welcome) {
      const { getAuth } = await import("firebase-admin/auth");
      const userRecord = await getAuth(app).getUser(uid);
      const createdMs = userRecord.metadata?.creationTime ? Date.parse(userRecord.metadata.creationTime) : 0;
      if (createdMs > 0 && Date.now() - createdMs <= NEW_USER_WELCOME_WINDOW_MS) {
        const welcomeRes = await sendPushNotification({
          eventId: `welcome_${uid}`,
          category: "welcome",
          title: "Welcome to SwariBet!",
          body: `Your account is ready${params.displayName ? `, ${params.displayName.split(" ")[0]}` : ""}. Turn on match & deposit alerts right here anytime.`,
          url: "/profile",
          targetType: "single",
          targetUids: [uid],
          createdBy: "system:auth-onCreate-check"
        });
        if (welcomeRes.status !== "duplicate") {
          welcomeTriggered = welcomeRes.sentCount > 0;
          welcomeStatus = welcomeRes.status;
        }
      }
    }
  } catch {
  }
  return {
    ok: true,
    tokenHash,
    tokenSuffix: record.tokenSuffix,
    isNewDevice,
    deviceLabel: record.deviceLabel,
    platform: record.platform,
    preferences: record.preferences,
    welcomeTriggered,
    welcomeStatus
  };
}
async function unregisterDeviceToken(params) {
  const uid = String(params.uid || "").trim();
  const targetHash = params.tokenHash ? String(params.tokenHash).trim() : params.token ? hashPushToken(String(params.token).trim()) : "";
  if (!uid || !targetHash) {
    return { ok: false, removed: false, error: "Missing device identifier." };
  }
  const devices = await loadAllDevices();
  const target = devices.find((d) => d.tokenHash === targetHash);
  if (!target) {
    return { ok: true, removed: false };
  }
  if (target.uid !== uid) {
    return { ok: false, removed: false, error: "Forbidden: cannot remove another user device." };
  }
  await deleteDeviceByHash(targetHash);
  return { ok: true, removed: true };
}
async function updateDevicePreferences(params) {
  const uid = String(params.uid || "").trim();
  if (!uid) return { ok: false, error: "Authentication required." };
  const targetHash = params.tokenHash ? String(params.tokenHash).trim() : params.token ? hashPushToken(String(params.token).trim()) : "";
  const devices = await loadAllDevices();
  const mine = targetHash ? devices.filter((d) => d.uid === uid && d.tokenHash === targetHash) : devices.filter((d) => d.uid === uid);
  if (mine.length === 0) {
    return {
      ok: true,
      updatedCount: 0,
      preferences: normalizePreferences(params.preferences)
    };
  }
  const db = await getPrimaryAdminDb().catch(() => null);
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  let lastPrefs = mine[0].preferences;
  for (const dev of mine) {
    const nextPrefs = params.preferences ? normalizePreferences({ ...dev.preferences, ...params.preferences }) : dev.preferences;
    const updated = {
      ...dev,
      enabled: params.enabled !== void 0 ? Boolean(params.enabled) : dev.enabled,
      preferences: nextPrefs,
      updatedAtIso: nowIso
    };
    localStore.devices[dev.tokenHash] = updated;
    lastPrefs = nextPrefs;
    if (db) {
      try {
        await db.collection("pushDevices").doc(dev.tokenHash).set(updated, { merge: true });
      } catch {
      }
    }
  }
  persistLocalStore();
  return { ok: true, updatedCount: mine.length, preferences: lastPrefs };
}
async function listMyPushDevices(uid) {
  const devices = await loadAllDevices();
  const mine = devices.filter((d) => d.uid === uid).sort((a, b) => Date.parse(b.updatedAtIso || "") - Date.parse(a.updatedAtIso || ""));
  return {
    devices: mine.map((d) => ({
      tokenHash: d.tokenHash,
      tokenSuffix: d.tokenSuffix,
      platform: d.platform,
      deviceLabel: d.deviceLabel,
      enabled: d.enabled,
      preferences: normalizePreferences(d.preferences),
      updatedAtIso: d.updatedAtIso,
      lastSeenIso: d.lastSeenIso
    })),
    preferences: mine[0] ? normalizePreferences(mine[0].preferences) : { ...DEFAULT_PREFERENCES }
  };
}
async function sendPushNotification(params) {
  const settings = await getPushConfig();
  const category = normalizeCategory(params.category);
  const title = String(params.title || "").trim().slice(0, 90);
  const body = String(params.body || "").trim().slice(0, 260);
  const safeUrl = sanitizePushUrl(params.url);
  const eventId = sanitizeEventId(
    params.eventId || `${category}_${Date.now()}_${crypto3.randomBytes(4).toString("hex")}`
  );
  const targetUids = Array.from(
    new Set((params.targetUids || []).map((u) => String(u || "").trim()).filter(Boolean))
  );
  const createdAtIso = (/* @__PURE__ */ new Date()).toISOString();
  if (!title || !body) {
    const failedRec = {
      eventId,
      category,
      title,
      body,
      url: safeUrl,
      targetType: params.targetType,
      targetUids,
      attemptedCount: 0,
      sentCount: 0,
      failureCount: 0,
      skippedCount: 0,
      prunedTokensCount: 0,
      status: "failed",
      note: "Notification title and message are required.",
      errors: [],
      createdBy: params.createdBy,
      createdAtIso
    };
    return failedRec;
  }
  if (!params.skipIdempotency) {
    const claimed = await claimIdempotencyKey(eventId, category);
    if (!claimed) {
      return {
        eventId,
        category,
        title,
        body,
        url: safeUrl,
        targetType: params.targetType,
        targetUids,
        attemptedCount: 0,
        sentCount: 0,
        failureCount: 0,
        skippedCount: 0,
        prunedTokensCount: 0,
        status: "duplicate",
        note: `Duplicate event ignored (idempotency key "${eventId}" already processed).`,
        errors: [],
        createdBy: params.createdBy,
        createdAtIso
      };
    }
  }
  if (params.targetType !== "test" && !settings.categories[category]) {
    const rec = {
      eventId,
      category,
      title,
      body,
      url: safeUrl,
      targetType: params.targetType,
      targetUids,
      attemptedCount: 0,
      sentCount: 0,
      failureCount: 0,
      skippedCount: 0,
      prunedTokensCount: 0,
      status: "skipped",
      note: `Category "${category}" is disabled in Admin Push Settings.`,
      errors: [],
      createdBy: params.createdBy,
      createdAtIso
    };
    await updateIdempotencyStatus(eventId, "skipped");
    await recordPushHistory(rec);
    return rec;
  }
  const allDevices = await loadAllDevices();
  let candidateDevices = allDevices.filter((d) => d.enabled === true && isValidFcmTokenFormat(d.token));
  if (params.targetType === "selected" || params.targetType === "single" || params.targetType === "test") {
    const uidSet = new Set(targetUids);
    candidateDevices = candidateDevices.filter((d) => uidSet.has(d.uid));
  }
  const beforePrefCount = candidateDevices.length;
  const eligibleDevices = params.skipPreferenceCheckForTest ? candidateDevices : candidateDevices.filter((d) => normalizePreferences(d.preferences)[category] !== false);
  const skippedCount = Math.max(0, beforePrefCount - eligibleDevices.length);
  if (eligibleDevices.length === 0) {
    const rec = {
      eventId,
      category,
      title,
      body,
      url: safeUrl,
      targetType: params.targetType,
      targetUids,
      attemptedCount: 0,
      sentCount: 0,
      failureCount: 0,
      skippedCount,
      prunedTokensCount: 0,
      status: "skipped",
      note: targetUids.length > 0 ? "No opted-in registered FCM devices found for the selected user(s)." : "No opted-in registered FCM devices found for this category.",
      errors: [],
      createdBy: params.createdBy,
      createdAtIso
    };
    await updateIdempotencyStatus(eventId, "skipped");
    await recordPushHistory(rec);
    return rec;
  }
  const adminApp = await getPrimaryAdminApp();
  if (!adminApp) {
    const rec = {
      eventId,
      category,
      title,
      body,
      url: safeUrl,
      targetType: params.targetType,
      targetUids,
      attemptedCount: eligibleDevices.length,
      sentCount: 0,
      failureCount: eligibleDevices.length,
      skippedCount,
      prunedTokensCount: 0,
      status: "failed",
      note: "Firebase Admin SDK is not initialized for project swaribet. Upload a valid service-account JSON.",
      errors: [
        {
          uid: "",
          tokenSuffix: "",
          code: "admin-sdk-uninitialized",
          message: "Primary Firebase Admin app unavailable.",
          pruned: false
        }
      ],
      createdBy: params.createdBy,
      createdAtIso
    };
    await updateIdempotencyStatus(eventId, "failed");
    await recordPushHistory(rec);
    return rec;
  }
  const { getMessaging } = await import("firebase-admin/messaging");
  const messaging = getMessaging(adminApp);
  const isTextOnly = Boolean(params.textOnly);
  const iconUrl = isTextOnly ? "" : resolveNotificationIcon();
  const absLink = resolveAbsoluteClickUrl(safeUrl);
  const requireInteraction = true;
  let sentCount = 0;
  let failureCount = 0;
  let prunedTokensCount = 0;
  const collectedErrors = [];
  for (let i = 0; i < eligibleDevices.length; i += MAX_FCM_MULTICAST_BATCH) {
    const chunk = eligibleDevices.slice(i, i + MAX_FCM_MULTICAST_BATCH);
    const tokens = chunk.map((d) => d.token);
    try {
      const badgeUrl = isTextOnly ? "" : (() => {
        try {
          return `${new URL(iconUrl).origin}/api/app-badge.png?size=96`;
        } catch {
          return "https://swaribet.shop/api/app-badge.png?size=96";
        }
      })();
      const response = await messaging.sendEachForMulticast({
        tokens,
        notification: {
          title,
          body
        },
        data: {
          eventId,
          category,
          title,
          body,
          url: safeUrl,
          ...isTextOnly ? { textOnly: "true" } : { icon: iconUrl, badge: badgeUrl },
          tag: eventId,
          requireInteraction: "true",
          urgency: "high"
        },
        android: {
          priority: "high",
          ttl: 86400 * 1e3,
          notification: {
            title,
            body,
            ...isTextOnly ? {} : { icon: iconUrl },
            sound: "default",
            priority: "max",
            visibility: "public",
            defaultVibrateTimings: false,
            vibrateTimingsMillis: [300, 120, 300, 120, 450]
          }
        },
        webpush: {
          headers: {
            Urgency: "high",
            TTL: "86400"
          },
          notification: {
            title,
            body,
            ...isTextOnly ? {} : { icon: iconUrl, badge: badgeUrl },
            tag: eventId,
            renotify: true,
            requireInteraction,
            silent: false,
            vibrate: [300, 120, 300, 120, 450],
            data: {
              url: safeUrl,
              eventId,
              category,
              ...isTextOnly ? { textOnly: true } : {}
            }
          },
          fcmOptions: {
            link: absLink
          }
        }
      });
      sentCount += response.successCount;
      failureCount += response.failureCount;
      for (let idx = 0; idx < response.responses.length; idx += 1) {
        const resItem = response.responses[idx];
        if (!resItem.success) {
          const dev = chunk[idx];
          const errCode = String(resItem.error?.code || "unknown");
          const errMsg = sanitizeErrorMessage(resItem.error?.message || "FCM send failed");
          const shouldPrune = isInvalidTokenErrorCode(errCode);
          if (shouldPrune) {
            prunedTokensCount += 1;
            await deleteDeviceByHash(dev.tokenHash);
          }
          const summaryErr = {
            uid: dev.uid,
            tokenSuffix: dev.tokenSuffix,
            code: errCode,
            message: errMsg,
            pruned: shouldPrune
          };
          collectedErrors.push(summaryErr);
          await recordPushError({
            id: `err_${Date.now()}_${crypto3.randomBytes(3).toString("hex")}`,
            eventId,
            category,
            uid: dev.uid,
            tokenHash: dev.tokenHash,
            tokenSuffix: dev.tokenSuffix,
            code: errCode,
            message: errMsg,
            pruned: shouldPrune,
            createdAtIso: (/* @__PURE__ */ new Date()).toISOString()
          });
        }
      }
    } catch (batchErr) {
      const errCode = String(batchErr?.code || "fcm-batch-error");
      const errMsg = sanitizeErrorMessage(
        batchErr instanceof Error ? batchErr.message : String(batchErr)
      );
      failureCount += chunk.length;
      collectedErrors.push({
        uid: "",
        tokenSuffix: "",
        code: errCode,
        message: errMsg,
        pruned: false
      });
      await recordPushError({
        id: `err_${Date.now()}_${crypto3.randomBytes(3).toString("hex")}`,
        eventId,
        category,
        uid: "",
        tokenHash: "",
        tokenSuffix: "",
        code: errCode,
        message: errMsg,
        pruned: false,
        createdAtIso: (/* @__PURE__ */ new Date()).toISOString()
      });
    }
  }
  const finalStatus = sentCount > 0 && failureCount === 0 ? "sent" : sentCount > 0 && failureCount > 0 ? "partial" : "failed";
  const record = {
    eventId,
    category,
    title,
    body,
    url: safeUrl,
    targetType: params.targetType,
    targetUids,
    attemptedCount: eligibleDevices.length,
    sentCount,
    failureCount,
    skippedCount,
    prunedTokensCount,
    status: finalStatus,
    note: finalStatus === "sent" ? `Delivered via FCM HTTP v1 to ${sentCount} device(s).` : finalStatus === "partial" ? `Delivered to ${sentCount} device(s); ${failureCount} failed${prunedTokensCount > 0 ? ` (${prunedTokensCount} expired token(s) removed)` : ""}.` : `All ${failureCount} delivery attempt(s) failed${prunedTokensCount > 0 ? ` (${prunedTokensCount} expired token(s) removed)` : ""}.`,
    errors: collectedErrors.slice(0, 25),
    createdBy: params.createdBy,
    createdAtIso
  };
  await updateIdempotencyStatus(eventId, finalStatus);
  await recordPushHistory(record);
  return record;
}
async function sendVerifiedDepositNotification(params) {
  if (!params.uid || !params.reference || !(params.amount > 0)) return null;
  const displayRef = params.receiptNumber || params.reference;
  const formattedAmt = Number(params.amount).toLocaleString("en-KE", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  });
  return sendPushNotification({
    eventId: `deposit_${params.reference}`,
    category: "deposits",
    title: "Deposit Successful!",
    body: `${params.currency || "KES"} ${formattedAmt} has been credited to your SwariBet wallet (Ref: ${displayRef}).`,
    url: "/profile",
    targetType: "single",
    targetUids: [params.uid],
    createdBy: "system:verified-deposit"
  });
}
async function sendVerifiedBetStatusNotification(params) {
  const uid = String(params.uid || "").trim();
  const betId = String(params.betId || "").trim();
  if (!uid || !betId) {
    return { ok: false, error: "Missing bet identifier." };
  }
  const db = await getPrimaryAdminDb();
  if (!db) {
    return { ok: false, error: "Primary Firestore unavailable for bet verification." };
  }
  try {
    const betSnap = await db.collection("users").doc(uid).collection("bets").doc(betId).get();
    if (!betSnap.exists) {
      return { ok: false, error: "Bet record not found." };
    }
    const betData = betSnap.data();
    const status = String(betData.status || "").toLowerCase();
    if (status !== "won" && status !== "lost" && status !== "cashed_out") {
      return { ok: false, error: "Bet is not settled yet; notification withheld." };
    }
    const ticket = String(betData.ticketCode || betId.slice(0, 8)).slice(0, 28);
    let title = "Bet Status Updated";
    let body = `Your ticket ${ticket} status changed to ${status.replace("_", " ")}.`;
    if (status === "won") {
      const winAmt = Number(betData.potentialWin || 0).toLocaleString("en-KE", {
        maximumFractionDigits: 2
      });
      title = `You Won! Ticket ${ticket}`;
      body = `Congratulations! Ticket ${ticket} won KES ${winAmt} and is credited to your wallet.`;
    } else if (status === "cashed_out") {
      const cashAmt = Number(betData.cashoutValue || 0).toLocaleString("en-KE", {
        maximumFractionDigits: 2
      });
      title = `Cash Out Confirmed \u2014 ${ticket}`;
      body = `Ticket ${ticket} was cashed out for KES ${cashAmt}.`;
    } else if (status === "lost") {
      title = `Ticket Settled \u2014 ${ticket}`;
      body = `Ticket ${ticket} has settled. View your bet slip history in My Bets.`;
    }
    const record = await sendPushNotification({
      eventId: `bet_${betId}_${status}`,
      category: "bets",
      title,
      body,
      url: "/mybets",
      targetType: "single",
      targetUids: [uid],
      createdBy: "system:verified-bet-status"
    });
    return { ok: true, record };
  } catch (err) {
    return {
      ok: false,
      error: sanitizeErrorMessage(err instanceof Error ? err.message : String(err))
    };
  }
}
async function getAdminPushOverview() {
  const [settings, devices] = await Promise.all([getPushConfig(), loadAllDevices()]);
  let history = localStore.history;
  let errors = localStore.errors;
  try {
    const db = await getPrimaryAdminDb();
    if (db) {
      const [histSnap, errSnap] = await Promise.all([
        db.collection("pushHistory").orderBy("createdAtIso", "desc").limit(50).get(),
        db.collection("pushErrors").orderBy("createdAtIso", "desc").limit(60).get()
      ]);
      if (!histSnap.empty) {
        history = histSnap.docs.map((d) => d.data());
      }
      if (!errSnap.empty) {
        errors = errSnap.docs.map((d) => d.data());
      }
    }
  } catch {
  }
  const byPlatform = {};
  const catCounts = {
    welcome: 0,
    deposits: 0,
    bets: 0,
    account: 0,
    announcements: 0
  };
  const userMap = /* @__PURE__ */ new Map();
  let activeDevices = 0;
  for (const dev of devices) {
    if (dev.enabled) {
      activeDevices += 1;
      byPlatform[dev.platform] = (byPlatform[dev.platform] || 0) + 1;
      const prefs = normalizePreferences(dev.preferences);
      for (const cat of ALL_PUSH_CATEGORIES) {
        if (prefs[cat]) catCounts[cat] += 1;
      }
    }
    const existing = userMap.get(dev.uid);
    if (!existing) {
      userMap.set(dev.uid, {
        uid: dev.uid,
        email: dev.email || "",
        displayName: dev.displayName || "",
        deviceCount: 1,
        activeDeviceCount: dev.enabled ? 1 : 0,
        platforms: /* @__PURE__ */ new Set([dev.platform]),
        tokenSuffixes: [dev.tokenSuffix],
        lastSeenIso: dev.lastSeenIso,
        preferences: normalizePreferences(dev.preferences)
      });
    } else {
      existing.deviceCount += 1;
      if (dev.enabled) existing.activeDeviceCount += 1;
      existing.platforms.add(dev.platform);
      if (existing.tokenSuffixes.length < 5) existing.tokenSuffixes.push(dev.tokenSuffix);
      if (Date.parse(dev.lastSeenIso || "") > Date.parse(existing.lastSeenIso || "")) {
        existing.lastSeenIso = dev.lastSeenIso;
      }
      if (!existing.email && dev.email) existing.email = dev.email;
      if (!existing.displayName && dev.displayName) existing.displayName = dev.displayName;
    }
  }
  let totalSent = 0;
  let totalFailures = 0;
  let prunedTokens = 0;
  for (const h of history) {
    totalSent += Number(h.sentCount || 0);
    totalFailures += Number(h.failureCount || 0);
    prunedTokens += Number(h.prunedTokensCount || 0);
  }
  const pInfo = getPrimaryProjectInfo();
  return {
    projectInfo: {
      projectId: pInfo.projectId || PUSH_PROJECT_ID,
      senderId: PUSH_SENDER_ID,
      domain: PUSH_DOMAIN,
      databaseId: pInfo.databaseId,
      appName: pInfo.appName,
      credentialSource: getPrimaryCredentialSource()
    },
    settings,
    vapidConfigured: Boolean(settings.vapidPublicKey),
    stats: {
      totalDevices: devices.length,
      activeDevices,
      optedInUsers: Array.from(userMap.values()).filter((u) => u.activeDeviceCount > 0).length,
      totalSent,
      totalFailures,
      prunedTokens,
      byPlatform,
      byCategoryOptIn: catCounts
    },
    users: Array.from(userMap.values()).map((u) => ({
      uid: u.uid,
      email: u.email,
      displayName: u.displayName,
      deviceCount: u.deviceCount,
      activeDeviceCount: u.activeDeviceCount,
      platforms: Array.from(u.platforms),
      tokenSuffixes: u.tokenSuffixes,
      lastSeenIso: u.lastSeenIso,
      preferences: u.preferences
    })).sort((a, b) => Date.parse(b.lastSeenIso || "") - Date.parse(a.lastSeenIso || "")),
    history: history.slice(0, 50),
    errors: errors.slice(0, 60)
  };
}

// serverEmailService.ts
import dns from "node:dns";
import fs5 from "node:fs";
import path5 from "node:path";
import nodemailer from "nodemailer";
function escapeHtml(raw) {
  return String(raw || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function sanitizeSafeUrl(rawUrl) {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return "https://swaribet.shop/";
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return trimmed;
  }
  if (trimmed.startsWith("/")) {
    const base = (process.env.APP_URL || process.env.PUBLIC_APP_URL || "https://swaribet.shop").replace(/\/+$/, "");
    return `${base}${trimmed}`;
  }
  return "https://swaribet.shop/";
}
var PRIVATE_DIR2 = path5.resolve(process.cwd(), "private");
var GMAIL_CONFIG_PATH = path5.join(PRIVATE_DIR2, "gmail-config.json");
function readStoredGmailConfig() {
  try {
    if (!fs5.existsSync(GMAIL_CONFIG_PATH)) return null;
    const raw = JSON.parse(fs5.readFileSync(GMAIL_CONFIG_PATH, "utf8"));
    const user = String(raw?.user || "").trim();
    const pass = String(raw?.pass || "").replace(/\s+/g, "").trim();
    if (!user && !pass) return null;
    return {
      user,
      pass,
      fromName: typeof raw?.fromName === "string" ? raw.fromName.trim() : void 0,
      updatedAtIso: typeof raw?.updatedAtIso === "string" ? raw.updatedAtIso : void 0
    };
  } catch {
    return null;
  }
}
function saveGmailCredentials(input) {
  const prev = readStoredGmailConfig();
  const nextUser = input.user !== void 0 && input.user.trim() ? input.user.trim().toLowerCase() : prev?.user || String(process.env.GMAIL_USER || "").trim().toLowerCase();
  const nextPass = input.pass !== void 0 && input.pass.replace(/\s+/g, "").trim() ? input.pass.replace(/\s+/g, "").trim() : prev?.pass || String(process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "").trim();
  const nextFromName = input.fromName !== void 0 && input.fromName.trim() ? input.fromName.trim().slice(0, 60) : prev?.fromName || String(process.env.GMAIL_FROM_NAME || "SwariBet").trim() || "SwariBet";
  if (nextUser && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(nextUser)) {
    return { ok: false, error: "Enter a valid sender Gmail address (e.g. name@gmail.com)." };
  }
  if (nextPass && (nextPass.length < 12 || nextPass.length > 32)) {
    return { ok: false, error: "Gmail App Password must be 16 characters (spaces optional)." };
  }
  if (!nextUser && !nextPass) {
    return { ok: false, error: "Enter your sender Gmail address and 16-char App Password." };
  }
  try {
    if (!fs5.existsSync(PRIVATE_DIR2)) {
      fs5.mkdirSync(PRIVATE_DIR2, { recursive: true, mode: 448 });
    }
    const payload = {
      user: nextUser,
      pass: nextPass,
      fromName: nextFromName,
      updatedAtIso: (/* @__PURE__ */ new Date()).toISOString()
    };
    fs5.writeFileSync(GMAIL_CONFIG_PATH, JSON.stringify(payload, null, 2), { mode: 384 });
    cachedTransporter = null;
    cachedTransporterKey = "";
    cachedModeIndex = -1;
    return { ok: true, status: getGmailConfigStatus() };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message.slice(0, 140) : "Failed to save Gmail credentials."
    };
  }
}
function clearGmailCredentials() {
  try {
    if (fs5.existsSync(GMAIL_CONFIG_PATH)) {
      fs5.unlinkSync(GMAIL_CONFIG_PATH);
    }
  } catch {
  }
  cachedTransporter = null;
  cachedTransporterKey = "";
  cachedModeIndex = -1;
  return { ok: true, status: getGmailConfigStatus() };
}
function getGmailCredentials() {
  const stored = readStoredGmailConfig();
  const user = (stored?.user || String(process.env.GMAIL_USER || "")).trim();
  const pass = (stored?.pass || String(process.env.GMAIL_APP_PASSWORD || "")).replace(/\s+/g, "").trim();
  const fromName = (stored?.fromName || String(process.env.GMAIL_FROM_NAME || "SwariBet")).trim() || "SwariBet";
  return { user, pass, fromName };
}
function getGmailConfigStatus() {
  const { user, pass, fromName } = getGmailCredentials();
  if (!user || !pass) {
    return {
      configured: false,
      fromName,
      maskedUser: user ? `${user.slice(0, 2)}***` : "",
      reason: "Save your Gmail address and 16-char App Password inside Admin Studio or set server env vars."
    };
  }
  const [local, domain] = user.split("@");
  const maskedLocal = local && local.length > 2 ? `${local.slice(0, 2)}${"*".repeat(Math.min(6, local.length - 2))}` : "***";
  return {
    configured: true,
    fromName,
    maskedUser: domain ? `${maskedLocal}@${domain}` : maskedLocal
  };
}
function isDeliverablePlayerEmail(email) {
  const clean = String(email || "").trim().toLowerCase();
  if (!clean || clean.length > 180) return false;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) return false;
  if (clean.endsWith("@phone.swaribet.ke") || clean.endsWith("@swaribet.local") || clean.endsWith("@example.com")) {
    return false;
  }
  return true;
}
var SMTP_GMAIL_HOST = "smtp.gmail.com";
var SMTP_TIMEOUT_MS = {
  connectionTimeout: 1e4,
  greetingTimeout: 1e4,
  socketTimeout: 15e3
};
var cachedTransporterKey = "";
var cachedTransporter = null;
var cachedModeIndex = -1;
var GMAIL_TRANSPORT_MODES = [
  { label: "SMTPS 465 (IPv4)", port: 465, secure: true, preferIpv4: true },
  { label: "STARTTLS 587 (IPv4)", port: 587, secure: false, requireTLS: true, preferIpv4: true },
  { label: "SMTPS 465 (Auto DNS)", port: 465, secure: true, preferIpv4: false },
  { label: "STARTTLS 587 (Auto DNS)", port: 587, secure: false, requireTLS: true, preferIpv4: false }
];
async function resolveSmtpHost(preferIpv4) {
  if (!preferIpv4) return SMTP_GMAIL_HOST;
  try {
    const res = await dns.promises.lookup(SMTP_GMAIL_HOST, { family: 4 });
    if (res?.address) return res.address;
  } catch {
  }
  return SMTP_GMAIL_HOST;
}
function isRetryableSmtpError(err) {
  const e = err;
  if (!e) return true;
  if (e.code === "EAUTH" || e.responseCode === 535 || e.responseCode === 534) return false;
  const msg = String(e.message || "");
  if (/invalid login|username and password not accepted|app password/i.test(msg)) return false;
  const code = String(e.code || "");
  if (/^(ETIMEDOUT|ESOCKET|ECONNECTION|ECONNREFUSED|ECONNRESET|ENETUNREACH|EHOSTUNREACH|EAI_AGAIN)$/.test(code)) {
    return true;
  }
  if (/timeout|timed out|greeting never received|connection closed|socket hang up/i.test(msg)) {
    return true;
  }
  return false;
}
function formatGmailError(err) {
  const e = err;
  const msg = String(e?.message || "Failed to send Gmail message.");
  if (e?.code === "EAUTH" || e?.responseCode === 535 || /invalid login|not accepted/i.test(msg)) {
    return "Gmail login rejected. Turn on 2-Step Verification and paste a fresh 16-character Google App Password (not your regular Gmail password).";
  }
  if (isRetryableSmtpError(err)) {
    return "Connection timeout reaching smtp.gmail.com on both ports 465 and 587 (IPv4 & IPv6). Check firewall/outbound SMTP rules \u2014 some cloud hosts (such as Render Free) block outbound SMTP ports 465 and 587.";
  }
  return msg.slice(0, 240);
}
async function createGmailTransporterForMode(mode, user, pass) {
  const host = await resolveSmtpHost(mode.preferIpv4);
  return nodemailer.createTransport({
    host,
    port: mode.port,
    secure: mode.secure,
    ...mode.requireTLS ? { requireTLS: true } : {},
    auth: { user, pass },
    ...SMTP_TIMEOUT_MS,
    tls: {
      servername: SMTP_GMAIL_HOST,
      minVersion: "TLSv1.2"
    }
  });
}
function resolveDefaultLogoUrl() {
  const base = (process.env.APP_URL || process.env.PUBLIC_APP_URL || "https://swaribet.shop").replace(/\/+$/, "");
  return `${base}/api/app-icon.png?size=192`;
}
function buildSwariBetEmailHtml(params) {
  const safeBadge = escapeHtml(params.badge || "SWARIBET LIVE UPDATE");
  const safeHeadline = escapeHtml(params.headline);
  const safeBody = escapeHtml(params.body).replace(/\n/g, "<br/>");
  const safeCtaLabel = escapeHtml(params.ctaLabel || "Open SwariBet");
  const safeCtaUrl = escapeHtml(sanitizeSafeUrl(params.ctaUrl));
  const rawImg = String(params.imageUrl || "").trim();
  const safeImgUrl = /^https?:\/\//i.test(rawImg) ? escapeHtml(rawImg) : "";
  const rawLogo = String(params.logoUrl || "").trim();
  const safeLogoUrl = escapeHtml(
    /^https?:\/\//i.test(rawLogo) ? rawLogo : resolveDefaultLogoUrl()
  );
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:0;background:#070b12;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#f8fafc;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#070b12;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#0c121e;border:1px solid #1e293b;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:16px 24px;background:#05080d;border-bottom:1px solid rgba(251,191,36,0.28);">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="padding-right:12px;vertical-align:middle;">
                    <img src="${safeLogoUrl}" alt="SwariBet Logo" width="40" height="40" style="width:40px;height:40px;border-radius:10px;display:block;border:1px solid rgba(251,191,36,0.45);object-fit:cover;" />
                  </td>
                  <td style="vertical-align:middle;">
                    <div style="font-size:18px;font-weight:900;letter-spacing:0.3px;color:#ffffff;line-height:1.1;">Swari<span style="color:#fbbf24;">Bet</span></div>
                    <div style="font-size:10px;font-weight:700;letter-spacing:1px;color:#94a3b8;text-transform:uppercase;margin-top:2px;">Official Notification</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          ${safeImgUrl ? `<tr><td style="padding:0;background:#05080d;"><img src="${safeImgUrl}" alt="${safeHeadline}" width="600" style="width:100%;max-width:600px;height:auto;display:block;border:0;" /></td></tr>` : ""}
          <tr>
            <td style="padding:20px 24px 10px 24px;background:#0c121e;">
              <div style="font-size:11px;font-weight:800;letter-spacing:1px;color:#fbbf24;text-transform:uppercase;">${safeBadge}</div>
              <div style="margin-top:6px;font-size:22px;font-weight:800;color:#ffffff;line-height:1.25;">${safeHeadline}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:24px;font-size:14px;line-height:1.65;color:#e2e8f0;background:#080c09;">
              <p style="margin:0 0 18px 0;">${safeBody}</p>
              <div style="margin-bottom:20px;display:inline-block;padding:5px 14px;border-radius:999px;background:linear-gradient(180deg,#dc2626,#7f1d1d);border:1px solid #fbbf24;font-size:12px;font-weight:900;font-style:italic;color:#ffffff;">Play &bull; Bet &bull; <span style="color:#fde047;">Win Big!</span></div><br/>
              <a href="${safeCtaUrl}" style="display:inline-block;padding:12px 24px;background:linear-gradient(180deg,#fde047,#f59e0b);border:1px solid #fef9c3;color:#050806;text-decoration:none;border-radius:999px;font-weight:900;font-size:13px;">${safeCtaLabel}</a>
            </td>
          </tr>
          <tr>
            <td style="padding:14px 24px;border-top:1px solid rgba(245,158,11,0.35);font-size:11px;color:#fcd34d;background:#050806;">
              SwariBet &middot; Play &bull; Bet &bull; Win Big! &middot; Play Responsibly (18+) &middot; swaribet.shop
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
async function sendSwariBetEmail(params) {
  if (!isDeliverablePlayerEmail(params.to)) {
    return { ok: false, sent: false, error: "Recipient email is not deliverable." };
  }
  const { user, pass, fromName } = getGmailCredentials();
  if (!user || !pass) {
    return {
      ok: false,
      sent: false,
      error: "Gmail is not configured. Save your Gmail address and 16-char App Password inside Admin Studio or set server env vars."
    };
  }
  const safeUrl = sanitizeSafeUrl(params.ctaUrl);
  const textBody = `${params.headline}

${params.body}

${params.ctaLabel || "Open SwariBet"}: ${safeUrl}

SwariBet (18+ Play Responsibly)`;
  const mailOptions = {
    from: `"${fromName.replace(/"/g, "")}" <${user}>`,
    to: params.to.trim(),
    subject: String(params.subject || params.headline).slice(0, 140),
    priority: "high",
    headers: {
      "X-Priority": "1 (Highest)",
      "X-MSMail-Priority": "High",
      Importance: "High"
    },
    text: textBody,
    html: buildSwariBetEmailHtml(params)
  };
  const key = `${user}:${pass}`;
  if (cachedTransporterKey !== key) {
    cachedTransporter = null;
    cachedModeIndex = -1;
    cachedTransporterKey = key;
  }
  const attemptOrder = [];
  if (cachedModeIndex >= 0 && cachedModeIndex < GMAIL_TRANSPORT_MODES.length) {
    attemptOrder.push(cachedModeIndex);
  }
  for (let i = 0; i < GMAIL_TRANSPORT_MODES.length; i += 1) {
    if (!attemptOrder.includes(i)) attemptOrder.push(i);
  }
  let lastErr = null;
  for (const modeIdx of attemptOrder) {
    const mode = GMAIL_TRANSPORT_MODES[modeIdx];
    try {
      const transporter = cachedTransporter && cachedModeIndex === modeIdx ? cachedTransporter : await createGmailTransporterForMode(mode, user, pass);
      const info = await transporter.sendMail(mailOptions);
      cachedTransporter = transporter;
      cachedModeIndex = modeIdx;
      return { ok: true, sent: true, messageId: info.messageId };
    } catch (err) {
      lastErr = err;
      if (cachedModeIndex === modeIdx) {
        cachedTransporter = null;
        cachedModeIndex = -1;
      }
      if (!isRetryableSmtpError(err)) {
        return { ok: false, sent: false, error: formatGmailError(err) };
      }
    }
  }
  return { ok: false, sent: false, error: formatGmailError(lastErr) };
}
async function sendBulkSwariBetEmails(params) {
  const status = getGmailConfigStatus();
  const deduped = Array.from(
    new Set(
      params.recipients.map((r) => String(r || "").trim().toLowerCase()).filter((r) => isDeliverablePlayerEmail(r))
    )
  );
  const limit = Math.max(1, Math.min(200, params.maxRecipients || 80));
  const targetList = deduped.slice(0, limit);
  const skipped = Math.max(0, params.recipients.length - targetList.length);
  if (!status.configured) {
    return {
      configured: false,
      attempted: 0,
      sent: 0,
      failed: 0,
      skipped: params.recipients.length,
      lastError: status.reason
    };
  }
  let sent = 0;
  let failed = 0;
  let lastError;
  for (const recipient of targetList) {
    const res = await sendSwariBetEmail({
      to: recipient,
      subject: params.subject,
      headline: params.headline,
      body: params.body,
      ctaLabel: params.ctaLabel,
      ctaUrl: params.ctaUrl,
      badge: params.badge,
      imageUrl: params.imageUrl
    });
    if (res.sent) {
      sent += 1;
    } else {
      failed += 1;
      if (res.error) lastError = res.error;
    }
  }
  return {
    configured: true,
    attempted: targetList.length,
    sent,
    failed,
    skipped,
    lastError
  };
}

// serverFreeAiRouter.ts
import fs6 from "node:fs";
import path6 from "node:path";
import { GoogleGenAI } from "@google/genai";
var GEMINI_PRIMARY_MODEL = "gemini-3.5-flash-lite";
var DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b";
var GROQ_FALLBACK_MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"];
var DEFAULT_OPENROUTER_MODEL = "openrouter/free";
var CONFIG_DIR = path6.resolve(process.cwd(), "private");
var CONFIG_FILE = path6.join(CONFIG_DIR, "free-ai-config.json");
var REQUEST_TIMEOUT_MS = 18e3;
var cachedConfig = null;
function ensurePrivateDir() {
  if (!fs6.existsSync(CONFIG_DIR)) {
    fs6.mkdirSync(CONFIG_DIR, { recursive: true, mode: 448 });
  }
}
function readStoredConfig() {
  if (cachedConfig) return cachedConfig;
  try {
    if (fs6.existsSync(CONFIG_FILE)) {
      const raw = fs6.readFileSync(CONFIG_FILE, "utf8");
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        cachedConfig = {
          groqApiKey: typeof parsed.groqApiKey === "string" ? parsed.groqApiKey : void 0,
          groqModel: typeof parsed.groqModel === "string" ? parsed.groqModel : void 0,
          openrouterApiKey: typeof parsed.openrouterApiKey === "string" ? parsed.openrouterApiKey : void 0,
          openrouterModel: typeof parsed.openrouterModel === "string" ? parsed.openrouterModel : void 0,
          updatedAtIso: typeof parsed.updatedAtIso === "string" ? parsed.updatedAtIso : void 0
        };
        return cachedConfig;
      }
    }
  } catch {
  }
  cachedConfig = {};
  return cachedConfig;
}
function writeStoredConfig(next) {
  ensurePrivateDir();
  const clean = {
    ...next.groqApiKey ? { groqApiKey: next.groqApiKey } : {},
    ...next.groqModel ? { groqModel: next.groqModel } : {},
    ...next.openrouterApiKey ? { openrouterApiKey: next.openrouterApiKey } : {},
    ...next.openrouterModel ? { openrouterModel: next.openrouterModel } : {},
    updatedAtIso: (/* @__PURE__ */ new Date()).toISOString()
  };
  fs6.writeFileSync(CONFIG_FILE, JSON.stringify(clean, null, 2), { encoding: "utf8", mode: 384 });
  try {
    fs6.chmodSync(CONFIG_FILE, 384);
  } catch {
  }
  cachedConfig = clean;
}
function maskSecret(val) {
  const trimmed = val.trim();
  if (!trimmed) return "";
  if (trimmed.length <= 8) return `${trimmed.slice(0, 2)}***`;
  return `${trimmed.slice(0, 4)}***${trimmed.slice(-4)}`;
}
function sanitizeModelId(raw, fallback) {
  const cleaned = raw.trim().slice(0, 120);
  if (!cleaned) return fallback;
  if (!/^[a-zA-Z0-9._:@/-]+$/.test(cleaned)) return fallback;
  return cleaned;
}
function resolveEffectiveConfig() {
  const stored = readStoredConfig();
  return {
    groqApiKey: (stored.groqApiKey || process.env.GROQ_API_KEY || "").trim(),
    groqModel: sanitizeModelId(stored.groqModel || process.env.GROQ_MODEL || "", DEFAULT_GROQ_MODEL),
    openrouterApiKey: (stored.openrouterApiKey || process.env.OPENROUTER_API_KEY || "").trim(),
    openrouterModel: sanitizeModelId(
      stored.openrouterModel || process.env.OPENROUTER_MODEL || "",
      DEFAULT_OPENROUTER_MODEL
    ),
    updatedAtIso: stored.updatedAtIso || ""
  };
}
function getFreeAiStatus(geminiConfigured) {
  const cfg = resolveEffectiveConfig();
  const groqReady = Boolean(cfg.groqApiKey);
  const openrouterReady = Boolean(cfg.openrouterApiKey);
  const activeChain = [];
  if (geminiConfigured) {
    activeChain.push({
      id: "gemini-3.5-flash-lite",
      label: "Gemini 3.5 Flash-Lite",
      model: GEMINI_PRIMARY_MODEL
    });
  }
  if (groqReady) {
    activeChain.push({ id: "groq", label: "Groq Free", model: cfg.groqModel });
  }
  if (openrouterReady) {
    activeChain.push({ id: "openrouter", label: "OpenRouter Free", model: cfg.openrouterModel });
  }
  return {
    anyConfigured: activeChain.length > 0,
    gemini: {
      configured: geminiConfigured,
      primaryModel: GEMINI_PRIMARY_MODEL
    },
    groq: {
      configured: groqReady,
      model: cfg.groqModel,
      maskedKey: maskSecret(cfg.groqApiKey)
    },
    openrouter: {
      configured: openrouterReady,
      model: cfg.openrouterModel,
      maskedKey: maskSecret(cfg.openrouterApiKey)
    },
    activeChain,
    updatedAtIso: cfg.updatedAtIso
  };
}
function saveFreeAiConfig(patch) {
  const current = { ...readStoredConfig() };
  const updated = [];
  if (patch.groqApiKey !== void 0 && patch.groqApiKey.trim()) {
    const val = patch.groqApiKey.trim().replace(/^['"]+|['"]+$/g, "");
    if (val.length < 16 || val.length > 260) {
      return { ok: false, error: "Groq API key looks invalid (expected at least 16 characters)." };
    }
    current.groqApiKey = val;
    if (!updated.includes("Groq")) updated.push("Groq");
  }
  if (patch.groqModel !== void 0 && patch.groqModel.trim()) {
    current.groqModel = sanitizeModelId(patch.groqModel, DEFAULT_GROQ_MODEL);
    if (!updated.includes("Groq")) updated.push("Groq");
  }
  if (patch.openrouterApiKey !== void 0 && patch.openrouterApiKey.trim()) {
    const val = patch.openrouterApiKey.trim().replace(/^['"]+|['"]+$/g, "");
    if (val.length < 16 || val.length > 260) {
      return { ok: false, error: "OpenRouter API key looks invalid (expected at least 16 characters)." };
    }
    current.openrouterApiKey = val;
    if (!updated.includes("OpenRouter")) updated.push("OpenRouter");
  }
  if (patch.openrouterModel !== void 0 && patch.openrouterModel.trim()) {
    current.openrouterModel = sanitizeModelId(patch.openrouterModel, DEFAULT_OPENROUTER_MODEL);
    if (!updated.includes("OpenRouter")) updated.push("OpenRouter");
  }
  if (updated.length === 0) {
    return { ok: false, error: "Enter a Groq or OpenRouter key/model to save." };
  }
  writeStoredConfig(current);
  return { ok: true, updated };
}
function clearFreeAiProvider(provider) {
  const current = { ...readStoredConfig() };
  if (provider === "groq") {
    delete current.groqApiKey;
    delete current.groqModel;
  } else if (provider === "openrouter") {
    delete current.openrouterApiKey;
    delete current.openrouterModel;
  }
  writeStoredConfig(current);
}
function summarizeErr(err) {
  const raw = err instanceof Error ? err.message : String(err || "Request failed");
  const statusMatch = raw.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
  const compact = raw.replace(/\s+/g, " ").trim().slice(0, 140);
  if (statusMatch) {
    if (statusMatch[1] === "429") return "429 rate limit exceeded";
    if (statusMatch[1] === "503") return "503 high demand / temporarily unavailable";
    return `${statusMatch[1]}: ${compact}`;
  }
  return compact;
}
function extractJsonObjectText(raw) {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start >= 0 && end > start) {
    return candidate.slice(start, end + 1);
  }
  return candidate;
}
async function fetchJsonWithTimeout(url, init, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { status: res.status, ok: res.ok, json, text };
  } finally {
    clearTimeout(timer);
  }
}
async function callGemini(apiKey, params) {
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } }
  });
  const payload = {
    model: GEMINI_PRIMARY_MODEL,
    input: params.prompt,
    store: false,
    stream: false
  };
  if (params.systemInstruction) {
    payload.system_instruction = params.systemInstruction;
  }
  if (params.enableGoogleSearch) {
    payload.tools = [{ type: "google_search" }];
  } else if (params.requireJson) {
    payload.response_format = params.jsonSchema ? { type: "text", mime_type: "application/json", schema: params.jsonSchema } : { type: "text", mime_type: "application/json" };
  }
  const interaction = await ai.interactions.create(
    payload
  );
  const text = String(interaction.output_text || "").trim();
  if (!text) {
    throw new Error("Empty response from Gemini");
  }
  const citations = [];
  const seen = /* @__PURE__ */ new Set();
  if (Array.isArray(interaction.steps)) {
    for (const step of interaction.steps) {
      for (const part of step.content || []) {
        for (const ann of part.annotations || []) {
          if (ann.type === "url_citation" && ann.url && !seen.has(ann.url)) {
            seen.add(ann.url);
            citations.push({ title: String(ann.title || ann.url).slice(0, 80), url: ann.url });
          }
        }
      }
    }
  }
  return { text, citations: citations.length ? citations : void 0 };
}
function buildMessages(params) {
  const sysParts = [];
  if (params.systemInstruction) sysParts.push(params.systemInstruction);
  if (params.requireJson) {
    sysParts.push("IMPORTANT: Respond ONLY with a single valid JSON object. No markdown fences or extra prose.");
  }
  const messages = [];
  if (sysParts.length) {
    messages.push({ role: "system", content: sysParts.join("\n\n") });
  }
  messages.push({ role: "user", content: params.prompt });
  return messages;
}
async function callOpenAiCompatible(url, headers, model, params, allowJsonMode) {
  const body = {
    model,
    messages: buildMessages(params),
    max_tokens: params.maxTokens || 700,
    temperature: params.requireJson ? 0.2 : 0.7
  };
  if (allowJsonMode && params.requireJson) {
    body.response_format = { type: "json_object" };
  }
  const res = await fetchJsonWithTimeout(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    const errObj = res.json;
    const msg = typeof errObj?.error === "string" ? errObj.error : errObj?.error?.message || res.text.slice(0, 140);
    throw new Error(`${res.status} ${msg}`);
  }
  const data = res.json;
  const content = String(data?.choices?.[0]?.message?.content || "").trim();
  if (!content) throw new Error("Empty completion response");
  return content;
}
async function generateFreeAiText(params) {
  const cfg = resolveEffectiveConfig();
  const attempts = [];
  const geminiKey = String(params.geminiApiKey || "").trim();
  const shouldTry = (id) => !params.onlyProvider || params.onlyProvider === id;
  if (shouldTry("gemini-3.5-flash-lite") && geminiKey) {
    try {
      const result = await callGemini(geminiKey, params);
      attempts.push({ provider: "gemini-3.5-flash-lite", model: GEMINI_PRIMARY_MODEL, ok: true });
      return {
        ok: true,
        text: params.requireJson ? extractJsonObjectText(result.text) : result.text,
        provider: "gemini-3.5-flash-lite",
        model: GEMINI_PRIMARY_MODEL,
        citations: result.citations,
        attempts
      };
    } catch (err) {
      attempts.push({
        provider: "gemini-3.5-flash-lite",
        model: GEMINI_PRIMARY_MODEL,
        ok: false,
        error: summarizeErr(err)
      });
    }
  }
  if (shouldTry("groq") && cfg.groqApiKey) {
    const modelsToTry = [cfg.groqModel];
    for (const candidate of GROQ_FALLBACK_MODELS) {
      if (!modelsToTry.includes(candidate) && modelsToTry.length < 2) {
        modelsToTry.push(candidate);
      }
    }
    for (const m of modelsToTry) {
      try {
        const text = await callOpenAiCompatible(
          "https://api.groq.com/openai/v1/chat/completions",
          { Authorization: `Bearer ${cfg.groqApiKey}` },
          m,
          params,
          Boolean(params.requireJson)
        );
        attempts.push({ provider: "groq", model: m, ok: true });
        return {
          ok: true,
          text: params.requireJson ? extractJsonObjectText(text) : text,
          provider: "groq",
          model: m,
          attempts
        };
      } catch (err) {
        attempts.push({ provider: "groq", model: m, ok: false, error: summarizeErr(err) });
      }
    }
  }
  if (shouldTry("openrouter") && cfg.openrouterApiKey) {
    try {
      const text = await callOpenAiCompatible(
        "https://openrouter.ai/api/v1/chat/completions",
        {
          Authorization: `Bearer ${cfg.openrouterApiKey}`,
          "HTTP-Referer": process.env.APP_URL || "https://swaribet.com",
          "X-Title": "SwariBet"
        },
        cfg.openrouterModel,
        params,
        false
      );
      attempts.push({ provider: "openrouter", model: cfg.openrouterModel, ok: true });
      return {
        ok: true,
        text: params.requireJson ? extractJsonObjectText(text) : text,
        provider: "openrouter",
        model: cfg.openrouterModel,
        attempts
      };
    } catch (err) {
      attempts.push({
        provider: "openrouter",
        model: cfg.openrouterModel,
        ok: false,
        error: summarizeErr(err)
      });
    }
  }
  if (attempts.length === 0) {
    return {
      ok: false,
      text: "",
      attempts,
      error: params.onlyProvider ? `${params.onlyProvider} is not configured yet.` : "No AI provider is configured. Add a Groq or OpenRouter free key in Admin AI Providers, or set GEMINI_API_KEY on the server."
    };
  }
  const summary = attempts.map((a) => `${a.provider}: ${a.error || "failed"}`).join(" | ").slice(0, 320);
  return {
    ok: false,
    text: "",
    attempts,
    error: `All configured AI providers failed (${summary})`
  };
}

// serverFreeSportsFeeds.ts
var ESPN_LEAGUE_LABELS = {
  "eng.1": { league: "Premier League", country: "England", popular: true },
  "eng.2": { league: "Championship", country: "England", popular: true },
  "eng.3": { league: "League One", country: "England", popular: false },
  "eng.fa": { league: "FA Cup", country: "England", popular: true },
  "eng.league_cup": { league: "EFL Cup", country: "England", popular: true },
  "esp.1": { league: "La Liga", country: "Spain", popular: true },
  "esp.2": { league: "La Liga 2", country: "Spain", popular: false },
  "esp.copa_del_rey": { league: "Copa del Rey", country: "Spain", popular: true },
  "ita.1": { league: "Serie A", country: "Italy", popular: true },
  "ita.2": { league: "Serie B", country: "Italy", popular: false },
  "ita.coppa_italia": { league: "Coppa Italia", country: "Italy", popular: true },
  "ger.1": { league: "Bundesliga", country: "Germany", popular: true },
  "ger.2": { league: "2. Bundesliga", country: "Germany", popular: false },
  "ger.dfb_pokal": { league: "DFB Pokal", country: "Germany", popular: true },
  "fra.1": { league: "Ligue 1", country: "France", popular: true },
  "fra.coupe_de_france": { league: "Coupe de France", country: "France", popular: true },
  "uefa.champions": { league: "UEFA Champions League", country: "Europe", popular: true },
  "uefa.europa": { league: "UEFA Europa League", country: "Europe", popular: true },
  "uefa.europa.conf": { league: "UEFA Conference League", country: "Europe", popular: true },
  "uefa.nations": { league: "UEFA Nations League", country: "Europe", popular: true },
  "caf.champions": { league: "CAF Champions League", country: "Africa", popular: true },
  "caf.confed": { league: "CAF Confederation Cup", country: "Africa", popular: true },
  "caf.nations": { league: "Africa Cup of Nations", country: "Africa", popular: true },
  "fifa.world": { league: "FIFA World Cup", country: "International", popular: true },
  "ned.1": { league: "Eredivisie", country: "Netherlands", popular: true },
  "por.1": { league: "Primeira Liga", country: "Portugal", popular: true },
  "tur.1": { league: "Super Lig", country: "Turkey", popular: true },
  "bel.1": { league: "Pro League", country: "Belgium", popular: false },
  "sco.1": { league: "Scottish Premiership", country: "Scotland", popular: false },
  "aus.1": { league: "A-League", country: "Australia", popular: false },
  "ind.1": { league: "Indian Super League", country: "India", popular: false },
  "usa.1": { league: "MLS", country: "USA", popular: true },
  "mex.1": { league: "Liga MX", country: "Mexico", popular: false },
  "bra.1": { league: "Brasileirao Serie A", country: "Brazil", popular: true },
  "arg.1": { league: "Liga Profesional", country: "Argentina", popular: false },
  "rsa.1": { league: "South Africa PSL", country: "South Africa", popular: true },
  "ken.1": { league: "FKF Premier League", country: "Kenya", popular: true },
  "uga.1": { league: "Uganda Premier League", country: "Uganda", popular: false },
  "tan.1": { league: "Tanzania Ligi Kuu", country: "Tanzania", popular: false },
  "conmebol.libertadores": { league: "Copa Libertadores", country: "South America", popular: true }
};
var POPULAR_LIVESCORE_COMPETITIONS = /* @__PURE__ */ new Set([
  "premier league",
  "la liga",
  "serie a",
  "bundesliga",
  "ligue 1",
  "champions league",
  "europa league",
  "conference league",
  "championship",
  "eredivisie",
  "primeira liga",
  "super lig",
  "nba",
  "euroleague",
  "nhl",
  "khl",
  "ipl",
  "big bash",
  "fkf premier league",
  "caf champions league",
  "a-league",
  "nbl"
]);
function safeHttpsLogo(raw) {
  const s = String(raw || "").trim();
  if (!s || s.length > 500) return void 0;
  try {
    const parsed = new URL(s);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    return void 0;
  }
  return void 0;
}
function liveScoreTeamLogo(img) {
  const raw = String(img || "").trim().replace(/^\/+/, "");
  if (!raw || raw.includes("..") || raw.length > 200) return void 0;
  if (raw.startsWith("enet/")) {
    return safeHttpsLogo(`https://lsm-static-prod.livescore.com/medium/${raw}`);
  }
  return safeHttpsLogo(`https://storage.livescore.com/images/team/medium/${raw}`);
}
function parseLiveScoreEatTimestamp(esd) {
  const str = String(esd || "").trim();
  if (!/^\d{14}$/.test(str)) return NaN;
  const y = str.slice(0, 4);
  const mo = str.slice(4, 6);
  const d = str.slice(6, 8);
  const h = str.slice(8, 10);
  const mi = str.slice(10, 12);
  const s = str.slice(12, 14);
  return Date.parse(`${y}-${mo}-${d}T${h}:${mi}:${s}+03:00`);
}
function formatYyyymmddNairobi(dayOffset) {
  const dt = new Date(Date.now() + dayOffset * 864e5);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(dt);
  return parts.replace(/-/g, "");
}
function formatIsoDateNairobi(dayOffset) {
  const dt = new Date(Date.now() + dayOffset * 864e5);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(dt);
}
function americanToDecimalOdds(raw) {
  if (raw === null || raw === void 0) return null;
  const str = String(raw).trim().toUpperCase();
  if (!str || str === "OFF" || str === "N/A" || str === "NL") return null;
  if (str === "EVEN" || str === "EV" || str === "PK") return 2;
  const num = Number(str.replace(/^\+/, ""));
  if (!Number.isFinite(num) || num === 0) return null;
  const dec = num > 0 ? 1 + num / 100 : 1 + 100 / Math.abs(num);
  if (!Number.isFinite(dec) || dec < 1.02 || dec > 65) return null;
  return Number(dec.toFixed(2));
}
function extractEspnOdds(oddsObj, sport) {
  if (!oddsObj || typeof oddsObj !== "object") return void 0;
  const ml = oddsObj.moneyline || {};
  const o1 = americanToDecimalOdds(ml.home?.current?.odds) ?? americanToDecimalOdds(ml.home?.close?.odds) ?? americanToDecimalOdds(ml.home?.open?.odds) ?? americanToDecimalOdds(oddsObj.homeTeamOdds?.moneyLine);
  const o2 = americanToDecimalOdds(ml.away?.current?.odds) ?? americanToDecimalOdds(ml.away?.close?.odds) ?? americanToDecimalOdds(ml.away?.open?.odds) ?? americanToDecimalOdds(oddsObj.awayTeamOdds?.moneyLine);
  const ox = sport === "football" || sport === "rugby" ? americanToDecimalOdds(ml.draw?.current?.odds) ?? americanToDecimalOdds(ml.draw?.close?.odds) ?? americanToDecimalOdds(ml.draw?.open?.odds) ?? americanToDecimalOdds(oddsObj.drawOdds?.moneyLine) ?? void 0 : void 0;
  if (!o1 || !o2) return void 0;
  const over = americanToDecimalOdds(oddsObj.total?.over?.current?.odds) ?? americanToDecimalOdds(oddsObj.total?.over?.close?.odds) ?? americanToDecimalOdds(oddsObj.overOdds) ?? void 0;
  const under = americanToDecimalOdds(oddsObj.total?.under?.current?.odds) ?? americanToDecimalOdds(oddsObj.total?.under?.close?.odds) ?? americanToDecimalOdds(oddsObj.underOdds) ?? void 0;
  return {
    o1,
    ox,
    o2,
    over,
    under,
    provider: typeof oddsObj.provider?.name === "string" ? oddsObj.provider.name : "ESPN"
  };
}
function humanizeSeasonSlug(slug) {
  const clean = String(slug || "").replace(/^\d{4}(-\d{2,4})?-/, "").replace(/[-_]+/g, " ").trim();
  if (!clean) return "International Football";
  return clean.replace(/\b\w/g, (c) => c.toUpperCase());
}
function inferEspnSoccerLeague(ev, fallback) {
  const comp = ev?.competitions?.[0];
  const odds0 = comp?.odds?.[0];
  const tagLeague = odds0?.moneyline?.home?.current?.link?.tracking?.tags?.league || odds0?.moneyline?.away?.current?.link?.tracking?.tags?.league || odds0?.moneyline?.draw?.current?.link?.tracking?.tags?.league || ev?.league?.slug || "";
  const slug = String(tagLeague || "").toLowerCase().trim();
  if (slug && ESPN_LEAGUE_LABELS[slug]) {
    return ESPN_LEAGUE_LABELS[slug];
  }
  if (fallback && fallback.league !== "International Football") {
    return fallback;
  }
  const seasonSlug = String(ev?.season?.slug || "").toLowerCase();
  if (seasonSlug.includes("premier-league") || seasonSlug.includes("epl")) {
    return { league: "Premier League", country: "England", popular: true };
  }
  if (seasonSlug.includes("laliga") || seasonSlug.includes("la-liga")) {
    return { league: "La Liga", country: "Spain", popular: true };
  }
  if (seasonSlug.includes("serie-a")) {
    return { league: "Serie A", country: "Italy", popular: true };
  }
  if (seasonSlug.includes("bundesliga")) {
    return { league: "Bundesliga", country: "Germany", popular: true };
  }
  if (seasonSlug.includes("ligue-1")) {
    return { league: "Ligue 1", country: "France", popular: true };
  }
  if (seasonSlug.includes("champions-league")) {
    return { league: "UEFA Champions League", country: "Europe", popular: true };
  }
  if (seasonSlug.includes("europa")) {
    return { league: "UEFA Europa League", country: "Europe", popular: true };
  }
  if (seasonSlug.includes("coupe-de-france")) {
    return { league: "Coupe de France", country: "France", popular: true };
  }
  if (seasonSlug.includes("caf")) {
    return { league: "CAF Competitions", country: "Africa", popular: true };
  }
  return {
    league: humanizeSeasonSlug(ev?.season?.slug),
    country: "International",
    popular: false
  };
}
function parseOptionalInt(val) {
  if (val === null || val === void 0 || val === "") return void 0;
  const n = Number.parseInt(String(val).trim(), 10);
  return Number.isFinite(n) ? n : void 0;
}
async function safeFetchJson(url, timeoutMs = 5500) {
  try {
    const res = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "Mozilla/5.0 (compatible; SwariBet/1.0)"
      },
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}
async function fetchLiveScoreFeeds() {
  const active = [];
  const finishedFootball = [];
  const now = Date.now();
  const seen = /* @__PURE__ */ new Set();
  const d0 = formatYyyymmddNairobi(0);
  const d1 = formatYyyymmddNairobi(1);
  const d2 = formatYyyymmddNairobi(2);
  const requests = [
    { url: "https://prod-public-api.livescore.com/v1/api/app/live/soccer/3?locale=en&MD=1", sport: "football", isLiveFeed: true },
    { url: "https://prod-public-api.livescore.com/v1/api/app/live/basketball/3?locale=en&MD=1", sport: "basketball", isLiveFeed: true },
    { url: "https://prod-public-api.livescore.com/v1/api/app/live/hockey/3?locale=en&MD=1", sport: "hockey", isLiveFeed: true },
    { url: "https://prod-public-api.livescore.com/v1/api/app/live/cricket/3?locale=en&MD=1", sport: "cricket", isLiveFeed: true },
    { url: "https://prod-public-api.livescore.com/v1/api/app/live/tennis/3?locale=en&MD=1", sport: "tennis", isLiveFeed: true },
    { url: `https://prod-public-api.livescore.com/v1/api/app/date/soccer/${d0}/3?locale=en&MD=1`, sport: "football", isLiveFeed: false },
    { url: `https://prod-public-api.livescore.com/v1/api/app/date/soccer/${d1}/3?locale=en&MD=1`, sport: "football", isLiveFeed: false },
    { url: `https://prod-public-api.livescore.com/v1/api/app/date/soccer/${d2}/3?locale=en&MD=1`, sport: "football", isLiveFeed: false },
    { url: `https://prod-public-api.livescore.com/v1/api/app/date/basketball/${d0}/3?locale=en&MD=1`, sport: "basketball", isLiveFeed: false },
    { url: `https://prod-public-api.livescore.com/v1/api/app/date/basketball/${d1}/3?locale=en&MD=1`, sport: "basketball", isLiveFeed: false },
    { url: `https://prod-public-api.livescore.com/v1/api/app/date/hockey/${d0}/3?locale=en&MD=1`, sport: "hockey", isLiveFeed: false },
    { url: `https://prod-public-api.livescore.com/v1/api/app/date/hockey/${d1}/3?locale=en&MD=1`, sport: "hockey", isLiveFeed: false },
    { url: `https://prod-public-api.livescore.com/v1/api/app/date/cricket/${d0}/3?locale=en&MD=1`, sport: "cricket", isLiveFeed: false },
    { url: `https://prod-public-api.livescore.com/v1/api/app/date/cricket/${d1}/3?locale=en&MD=1`, sport: "cricket", isLiveFeed: false },
    { url: `https://prod-public-api.livescore.com/v1/api/app/date/tennis/${d0}/3?locale=en&MD=1`, sport: "tennis", isLiveFeed: false },
    { url: `https://prod-public-api.livescore.com/v1/api/app/date/tennis/${d1}/3?locale=en&MD=1`, sport: "tennis", isLiveFeed: false }
  ];
  const payloads = await Promise.all(requests.map((r) => safeFetchJson(r.url, 5500)));
  payloads.forEach((json, idx) => {
    const reqMeta = requests[idx];
    const stages = Array.isArray(json?.Stages) ? json.Stages : [];
    for (const st of stages) {
      const league = String(st?.Snm || reqMeta.sport.toUpperCase()).trim();
      const country = String(st?.Cnm || "International").trim();
      const leagueLower = league.toLowerCase();
      const popular = Array.from(POPULAR_LIVESCORE_COMPETITIONS).some((k) => leagueLower.includes(k));
      const events = Array.isArray(st?.Events) ? st.Events : [];
      for (const ev of events) {
        const eid = String(ev?.Eid || "").trim();
        const homeTeam = String(ev?.T1?.[0]?.Nm || "").trim();
        const awayTeam = String(ev?.T2?.[0]?.Nm || "").trim();
        if (!homeTeam || !awayTeam) continue;
        const id = `ls-${reqMeta.sport}-${eid || `${homeTeam}-${awayTeam}`.replace(/[^a-zA-Z0-9_-]/g, "")}`;
        if (seen.has(id)) continue;
        const startTimeMs = parseLiveScoreEatTimestamp(ev?.Esd);
        if (!Number.isFinite(startTimeMs) || startTimeMs <= 0) continue;
        const epsRaw = String(ev?.Eps || "").trim();
        const epsUpper = epsRaw.toUpperCase();
        if (epsUpper.includes("POSTP") || epsUpper.includes("CANC") || epsUpper.includes("ABAND") || epsUpper.includes("SUSP") || epsUpper.includes("AWD")) {
          continue;
        }
        const epr = Number(ev?.Epr ?? -1);
        const esid = Number(ev?.Esid ?? 0);
        const isFinished = epsUpper === "FT" || epsUpper === "AET" || epsUpper === "AP" || epsUpper === "ENDED" || epsUpper === "FINAL" || epr === 2;
        const isLive = !isFinished && (reqMeta.isLiveFeed || epr === 1 || /\d+'|HT|1Q|2Q|3Q|4Q|OT|1P|2P|3P|BT|LIVE|INNINGS|DAY/i.test(epsRaw));
        let livePeriod;
        if (isLive) {
          if (reqMeta.sport === "football") {
            if (epsUpper === "HT" || epsUpper === "HALF TIME" || epsUpper === "BT") {
              livePeriod = "Half time";
            } else if (esid === 2) {
              livePeriod = "1st half";
            } else if (esid === 3 || esid === 4) {
              livePeriod = "2nd half";
            } else {
              const minMatch = epsRaw.match(/^(\d+)/);
              if (minMatch) {
                livePeriod = Number(minMatch[1]) > 45 ? "2nd half" : "1st half";
              } else {
                livePeriod = "Live";
              }
            }
          } else if (reqMeta.sport === "basketball") {
            livePeriod = epsRaw || "Live";
          } else if (reqMeta.sport === "hockey") {
            livePeriod = epsRaw || "Live";
          } else {
            livePeriod = "Live";
          }
        }
        const homeScore = isLive || isFinished ? parseOptionalInt(ev?.Tr1) : void 0;
        const awayScore = isLive || isFinished ? parseOptionalInt(ev?.Tr2) : void 0;
        const maxLiveAgeMs = reqMeta.sport === "cricket" ? 48 * 36e5 : 4 * 36e5;
        if (isLive && now - startTimeMs > maxLiveAgeMs) continue;
        const rec = {
          id,
          sport: reqMeta.sport,
          source: "livescore",
          league,
          country,
          homeTeam,
          awayTeam,
          homeLogo: liveScoreTeamLogo(ev?.T1?.[0]?.Img),
          awayLogo: liveScoreTeamLogo(ev?.T2?.[0]?.Img),
          startTimeMs,
          isLive,
          isFinished,
          liveMinute: isLive ? epsRaw || "Live" : isFinished ? "FT" : void 0,
          livePeriod,
          liveStatsSyncedAtMs: isLive ? now : void 0,
          statusText: epsRaw || (isFinished ? "FT" : void 0),
          homeScore,
          awayScore,
          popular
        };
        if (isFinished) {
          if (reqMeta.sport === "football" && homeScore !== void 0 && awayScore !== void 0) {
            seen.add(id);
            finishedFootball.push(rec);
          }
        } else if (isLive || startTimeMs >= now && startTimeMs <= now + 7 * 864e5) {
          seen.add(id);
          active.push(rec);
        }
      }
    }
  });
  const liveSoccer = active.filter((m) => m.isLive && m.sport === "football" && m.id.startsWith("ls-football-")).slice(0, 16);
  if (liveSoccer.length > 0) {
    await Promise.all(
      liveSoccer.map(async (m) => {
        const eid = m.id.replace("ls-football-", "");
        if (!/^\d+$/.test(eid)) return;
        const statJson = await safeFetchJson(
          `https://prod-public-api.livescore.com/v1/api/app/statistics/soccer/${eid}?locale=en`,
          3e3
        );
        const rows = Array.isArray(statJson?.Stat) ? statJson.Stat : [];
        if (rows.length === 0) return;
        let corners = 0;
        let yellows = 0;
        let reds = 0;
        for (const r of rows) {
          corners += Number(r?.Cos || 0) || 0;
          yellows += Number(r?.Ycs || 0) || 0;
          reds += (Number(r?.Rcs || 0) || 0) + (Number(r?.YRcs || 0) || 0);
        }
        m.liveCorners = corners;
        m.liveYellows = yellows;
        m.liveReds = reds;
      })
    );
  }
  return { active, finishedFootball };
}
function mapEspnEvent(ev, sport, fallbackLeague, fallbackCountry, fallbackPopular) {
  const comp = ev?.competitions?.[0];
  if (!comp || !Array.isArray(comp.competitors) || comp.competitors.length < 2) {
    return null;
  }
  const homeComp = comp.competitors.find((c) => c?.homeAway === "home") || comp.competitors[0];
  const awayComp = comp.competitors.find((c) => c?.homeAway === "away") || comp.competitors[1];
  const homeTeam = String(
    homeComp?.team?.displayName || homeComp?.team?.shortDisplayName || homeComp?.athlete?.displayName || ""
  ).trim();
  const awayTeam = String(
    awayComp?.team?.displayName || awayComp?.team?.shortDisplayName || awayComp?.athlete?.displayName || ""
  ).trim();
  if (!homeTeam || !awayTeam || homeTeam.toLowerCase() === "tbd" || awayTeam.toLowerCase() === "tbd") {
    return null;
  }
  const statusType = ev?.status?.type || comp?.status?.type || {};
  const state = String(statusType.state || "").toLowerCase();
  const statusName = String(statusType.name || "").toUpperCase();
  if (statusName.includes("POSTPONED") || statusName.includes("CANCELED") || statusName.includes("CANCELLED") || statusName.includes("ABANDONED")) {
    return null;
  }
  const isFinished = Boolean(statusType.completed) || state === "post";
  const isLive = !isFinished && state === "in";
  const startTimeMs = Date.parse(String(ev?.date || comp?.date || ""));
  if (!Number.isFinite(startTimeMs) || startTimeMs <= 0) return null;
  const leagueInfo = sport === "football" ? inferEspnSoccerLeague(ev, {
    league: fallbackLeague,
    country: fallbackCountry,
    popular: fallbackPopular
  }) : { league: fallbackLeague, country: fallbackCountry, popular: fallbackPopular };
  const liveClock = String(ev?.status?.displayClock || statusType.shortDetail || statusType.detail || "").trim() || void 0;
  const realOdds = extractEspnOdds(comp?.odds?.[0], sport);
  return {
    id: `espn-${sport}-${String(ev?.id || `${homeTeam}-${awayTeam}`).replace(/[^a-zA-Z0-9_-]/g, "")}`,
    sport,
    source: "espn",
    league: leagueInfo.league,
    country: leagueInfo.country,
    homeTeam,
    awayTeam,
    homeLogo: safeHttpsLogo(homeComp?.team?.logo || homeComp?.athlete?.flag?.href),
    awayLogo: safeHttpsLogo(awayComp?.team?.logo || awayComp?.athlete?.flag?.href),
    startTimeMs,
    isLive,
    isFinished,
    liveMinute: isLive ? liveClock || "Live" : isFinished ? "FT" : void 0,
    statusText: String(statusType.shortDetail || statusType.description || "").trim() || void 0,
    homeScore: isLive || isFinished ? parseOptionalInt(homeComp?.score) : void 0,
    awayScore: isLive || isFinished ? parseOptionalInt(awayComp?.score) : void 0,
    realOdds,
    popular: leagueInfo.popular
  };
}
async function fetchEspnWorldwideFeeds() {
  const active = [];
  const finishedFootball = [];
  const now = Date.now();
  const seen = /* @__PURE__ */ new Set();
  const soccerDates = [0, 1, 2, 3].map((offset) => formatYyyymmddNairobi(offset));
  const todayStr = soccerDates[0];
  const tomorrowStr = soccerDates[1];
  const espnTopSoccerSlugs = [
    "eng.1",
    "eng.2",
    "esp.1",
    "ita.1",
    "ger.1",
    "fra.1",
    "uefa.champions",
    "uefa.europa",
    "ned.1",
    "por.1",
    "tur.1",
    "bel.1",
    "sco.1",
    "aus.1",
    "bra.1",
    "arg.1",
    "usa.1"
  ];
  const requests = [
    // Worldwide soccer across 4 days
    ...soccerDates.map((d) => ({
      url: `https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard?dates=${d}`,
      sport: "football",
      league: "International Football",
      country: "International",
      popular: false
    })),
    // Top soccer leagues directly (ensures real bookmaker odds & full upcoming slate)
    ...espnTopSoccerSlugs.map((slug) => {
      const meta = ESPN_LEAGUE_LABELS[slug] || {
        league: slug.toUpperCase(),
        country: "International",
        popular: false
      };
      return {
        url: `https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/scoreboard`,
        sport: "football",
        league: meta.league,
        country: meta.country,
        popular: meta.popular
      };
    }),
    // Basketball (NBA, NCAA Men, NCAA Women, WNBA)
    {
      url: `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=${todayStr}`,
      sport: "basketball",
      league: "NBA",
      country: "USA",
      popular: true
    },
    {
      url: `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=${tomorrowStr}`,
      sport: "basketball",
      league: "NBA",
      country: "USA",
      popular: true
    },
    {
      url: `https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/scoreboard?limit=150&dates=${todayStr}`,
      sport: "basketball",
      league: "NCAA Basketball",
      country: "USA",
      popular: false
    },
    {
      url: `https://site.api.espn.com/apis/site/v2/sports/basketball/womens-college-basketball/scoreboard?limit=150&dates=${todayStr}`,
      sport: "basketball",
      league: "NCAA Women",
      country: "USA",
      popular: false
    },
    {
      url: "https://site.api.espn.com/apis/site/v2/sports/basketball/wnba/scoreboard",
      sport: "basketball",
      league: "WNBA",
      country: "USA",
      popular: true
    },
    // Tennis (ATP & WTA)
    {
      url: "https://site.api.espn.com/apis/site/v2/sports/tennis/atp/scoreboard",
      sport: "tennis",
      league: "ATP Tour",
      country: "International",
      popular: true
    },
    {
      url: "https://site.api.espn.com/apis/site/v2/sports/tennis/wta/scoreboard",
      sport: "tennis",
      league: "WTA Tour",
      country: "International",
      popular: true
    },
    // Rugby
    {
      url: "https://site.api.espn.com/apis/site/v2/sports/rugby/289234/scoreboard",
      sport: "rugby",
      league: "International Rugby",
      country: "International",
      popular: true
    },
    {
      url: "https://site.api.espn.com/apis/site/v2/sports/rugby/267979/scoreboard",
      sport: "rugby",
      league: "Gallagher Premiership",
      country: "England",
      popular: true
    },
    {
      url: "https://site.api.espn.com/apis/site/v2/sports/rugby/270557/scoreboard",
      sport: "rugby",
      league: "United Rugby Championship",
      country: "Europe",
      popular: true
    },
    {
      url: "https://site.api.espn.com/apis/site/v2/sports/rugby/270559/scoreboard",
      sport: "rugby",
      league: "Top 14",
      country: "France",
      popular: false
    },
    // Cricket
    {
      url: "https://site.api.espn.com/apis/site/v2/sports/cricket/8037/scoreboard",
      sport: "cricket",
      league: "International Cricket",
      country: "International",
      popular: true
    },
    // Ice Hockey (NHL)
    {
      url: "https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/scoreboard",
      sport: "hockey",
      league: "NHL",
      country: "USA / Canada",
      popular: true
    },
    {
      url: `https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/scoreboard?dates=${tomorrowStr}`,
      sport: "hockey",
      league: "NHL",
      country: "USA / Canada",
      popular: true
    },
    // Baseball (MLB)
    {
      url: "https://site.api.espn.com/apis/site/v2/sports/baseball/mlb/scoreboard",
      sport: "baseball",
      league: "MLB",
      country: "USA",
      popular: true
    },
    // American Football (NFL + College Football)
    {
      url: "https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard",
      sport: "american_football",
      league: "NFL",
      country: "USA",
      popular: true
    },
    {
      url: "https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard?limit=150",
      sport: "american_football",
      league: "NCAA Football",
      country: "USA",
      popular: false
    },
    // Volleyball
    {
      url: "https://site.api.espn.com/apis/site/v2/sports/volleyball/womens-college-volleyball/scoreboard",
      sport: "volleyball",
      league: "NCAA Volleyball",
      country: "USA",
      popular: false
    },
    // MMA / UFC
    {
      url: "https://site.api.espn.com/apis/site/v2/sports/mma/ufc/scoreboard",
      sport: "mma",
      league: "UFC",
      country: "International",
      popular: true
    }
  ];
  const payloads = await Promise.all(requests.map((r) => safeFetchJson(r.url, 5500)));
  payloads.forEach((json, idx) => {
    if (!json || !Array.isArray(json.events)) return;
    const reqMeta = requests[idx];
    for (const ev of json.events) {
      if (reqMeta.sport === "tennis" && Array.isArray(ev?.groupings)) {
        const tournamentName = String(ev?.name || reqMeta.league).trim();
        for (const group of ev.groupings) {
          const comps = Array.isArray(group?.competitions) ? group.competitions : [];
          for (const comp of comps.slice(0, 24)) {
            const syntheticEv = {
              id: comp?.id || ev?.id,
              date: comp?.date || ev?.date,
              status: comp?.status || ev?.status,
              competitions: [comp]
            };
            const mapped2 = mapEspnEvent(
              syntheticEv,
              "tennis",
              tournamentName,
              "International",
              true
            );
            if (!mapped2 || seen.has(mapped2.id)) continue;
            if (!mapped2.isFinished && (mapped2.isLive || mapped2.startTimeMs >= now)) {
              seen.add(mapped2.id);
              active.push(mapped2);
            }
          }
        }
        continue;
      }
      if (reqMeta.sport === "mma" && Array.isArray(ev?.competitions) && ev.competitions.length > 1) {
        const cardName = String(ev?.name || reqMeta.league).trim();
        for (const comp of ev.competitions.slice(0, 14)) {
          const syntheticEv = {
            id: comp?.id || ev?.id,
            date: comp?.date || ev?.date,
            status: comp?.status || ev?.status,
            competitions: [comp]
          };
          const mapped2 = mapEspnEvent(syntheticEv, "mma", cardName, "International", true);
          if (!mapped2 || seen.has(mapped2.id)) continue;
          if (!mapped2.isFinished && (mapped2.isLive || mapped2.startTimeMs >= now)) {
            seen.add(mapped2.id);
            active.push(mapped2);
          }
        }
        continue;
      }
      const mapped = mapEspnEvent(
        ev,
        reqMeta.sport,
        reqMeta.league,
        reqMeta.country,
        reqMeta.popular
      );
      if (!mapped || seen.has(mapped.id)) continue;
      if (mapped.isFinished) {
        if (mapped.sport === "football" && mapped.homeScore !== void 0 && mapped.awayScore !== void 0) {
          seen.add(mapped.id);
          finishedFootball.push(mapped);
        }
      } else if (mapped.isLive || mapped.startTimeMs >= now && mapped.startTimeMs <= now + 10 * 864e5) {
        seen.add(mapped.id);
        active.push(mapped);
      }
    }
  });
  return { active, finishedFootball };
}
async function fetchOpenLigaDbFeeds() {
  const active = [];
  const finishedFootball = [];
  const now = Date.now();
  const leagues = [
    { slug: "bl1", name: "Bundesliga", popular: true },
    { slug: "bl2", name: "2. Bundesliga", popular: false },
    { slug: "bl3", name: "3. Liga", popular: false },
    { slug: "dfb", name: "DFB Pokal", popular: true }
  ];
  const payloads = await Promise.all(
    leagues.map((l) => safeFetchJson(`https://api.openligadb.de/getmatchdata/${l.slug}`, 4e3))
  );
  payloads.forEach((rows, idx) => {
    if (!Array.isArray(rows)) return;
    const lg = leagues[idx];
    for (const m of rows) {
      const homeTeam = String(m?.team1?.teamName || m?.team1?.shortName || "").trim();
      const awayTeam = String(m?.team2?.teamName || m?.team2?.shortName || "").trim();
      if (!homeTeam || !awayTeam) continue;
      const startTimeMs = Date.parse(String(m?.matchDateTimeUTC || m?.matchDateTime || ""));
      if (!Number.isFinite(startTimeMs) || startTimeMs <= 0) continue;
      const isFinished = Boolean(m?.matchIsFinished);
      const isLive = !isFinished && startTimeMs <= now && now - startTimeMs <= 140 * 6e4;
      const finalRes = Array.isArray(m?.matchResults) ? m.matchResults.find((r) => r?.resultTypeID === 2) || m.matchResults[m.matchResults.length - 1] : null;
      const homeScore = finalRes ? parseOptionalInt(finalRes.pointsTeam1) : void 0;
      const awayScore = finalRes ? parseOptionalInt(finalRes.pointsTeam2) : void 0;
      const rec = {
        id: `oldb-football-${String(m?.matchID || `${homeTeam}-${awayTeam}`).replace(/[^a-zA-Z0-9_-]/g, "")}`,
        sport: "football",
        source: "openligadb",
        league: lg.name,
        country: "Germany",
        homeTeam,
        awayTeam,
        homeLogo: safeHttpsLogo(m?.team1?.teamIconUrl),
        awayLogo: safeHttpsLogo(m?.team2?.teamIconUrl),
        startTimeMs,
        isLive,
        isFinished,
        liveMinute: isLive ? `${Math.max(1, Math.min(90, Math.round((now - startTimeMs) / 6e4)))}'` : isFinished ? "FT" : void 0,
        statusText: isFinished ? "FT" : void 0,
        homeScore: isLive || isFinished ? homeScore : void 0,
        awayScore: isLive || isFinished ? awayScore : void 0,
        popular: lg.popular
      };
      if (isFinished) {
        if (homeScore !== void 0 && awayScore !== void 0 && now - startTimeMs <= 3 * 864e5) {
          finishedFootball.push(rec);
        }
      } else if (isLive || startTimeMs >= now && startTimeMs <= now + 10 * 864e5) {
        active.push(rec);
      }
    }
  });
  return { active, finishedFootball };
}
async function fetchTheSportsDbFeeds() {
  const active = [];
  const now = Date.now();
  const seen = /* @__PURE__ */ new Set();
  const todayIso = formatIsoDateNairobi(0);
  const leagues = [
    { id: "4328", sport: "football", league: "Premier League", country: "England", popular: true },
    { id: "4335", sport: "football", league: "La Liga", country: "Spain", popular: true },
    { id: "4332", sport: "football", league: "Serie A", country: "Italy", popular: true },
    { id: "4331", sport: "football", league: "Bundesliga", country: "Germany", popular: true },
    { id: "4480", sport: "football", league: "UEFA Champions League", country: "Europe", popular: true },
    { id: "4387", sport: "basketball", league: "NBA", country: "USA", popular: true },
    { id: "4460", sport: "cricket", league: "International Cricket", country: "International", popular: true }
  ];
  const daySports = [
    { q: "Volleyball", sport: "volleyball", fallbackLeague: "International Volleyball" },
    { q: "Ice Hockey", sport: "hockey", fallbackLeague: "International Ice Hockey" },
    { q: "Handball", sport: "handball", fallbackLeague: "International Handball" },
    { q: "Table Tennis", sport: "table_tennis", fallbackLeague: "International Table Tennis" },
    { q: "ESports", sport: "esoccer", fallbackLeague: "eSoccer" },
    { q: "Rugby", sport: "rugby", fallbackLeague: "International Rugby" },
    { q: "Cricket", sport: "cricket", fallbackLeague: "International Cricket" }
  ];
  const urls = [
    ...leagues.map((l) => ({
      url: `https://www.thesportsdb.com/api/v1/json/123/eventsnextleague.php?id=${l.id}`,
      sport: l.sport,
      league: l.league,
      country: l.country,
      popular: l.popular
    })),
    ...daySports.map((s) => ({
      url: `https://www.thesportsdb.com/api/v1/json/123/eventsday.php?d=${todayIso}&s=${encodeURIComponent(s.q)}`,
      sport: s.sport,
      league: s.fallbackLeague,
      country: "International",
      popular: false
    }))
  ];
  const payloads = await Promise.all(urls.map((u) => safeFetchJson(u.url, 4500)));
  payloads.forEach((json, idx) => {
    const events = Array.isArray(json?.events) ? json.events : [];
    const meta = urls[idx];
    for (const ev of events) {
      const homeTeam = String(ev?.strHomeTeam || "").trim();
      const awayTeam = String(ev?.strAwayTeam || "").trim();
      if (!homeTeam || !awayTeam) continue;
      const id = `tsdb-${meta.sport}-${String(ev?.idEvent || `${homeTeam}-${awayTeam}`).replace(/[^a-zA-Z0-9_-]/g, "")}`;
      if (seen.has(id)) continue;
      const isoRaw = ev?.strTimestamp || (ev?.dateEvent && ev?.strTime ? `${ev.dateEvent}T${ev.strTime}Z` : ev?.dateEvent);
      const startTimeMs = Date.parse(String(isoRaw || ""));
      if (!Number.isFinite(startTimeMs) || startTimeMs < now || startTimeMs > now + 10 * 864e5) {
        continue;
      }
      seen.add(id);
      active.push({
        id,
        sport: meta.sport,
        source: "thesportsdb",
        league: String(ev?.strLeague || meta.league).trim(),
        country: meta.country,
        homeTeam,
        awayTeam,
        homeLogo: safeHttpsLogo(ev?.strHomeTeamBadge),
        awayLogo: safeHttpsLogo(ev?.strAwayTeamBadge),
        startTimeMs,
        isLive: false,
        isFinished: false,
        popular: meta.popular
      });
    }
  });
  return active;
}
var cachedFreeFeeds = null;
async function fetchAllFreeForeverWorldwideFeeds() {
  if (cachedFreeFeeds && cachedFreeFeeds.expiresAt > Date.now()) {
    return cachedFreeFeeds.data;
  }
  const [lsRes, espnRes, oldbRes, tsdbActive] = await Promise.all([
    fetchLiveScoreFeeds().catch(() => ({ active: [], finishedFootball: [] })),
    fetchEspnWorldwideFeeds().catch(() => ({ active: [], finishedFootball: [] })),
    fetchOpenLigaDbFeeds().catch(() => ({ active: [], finishedFootball: [] })),
    fetchTheSportsDbFeeds().catch(() => [])
  ]);
  const data = {
    activeMatches: [...lsRes.active, ...espnRes.active, ...oldbRes.active, ...tsdbActive],
    finishedFootball: [...lsRes.finishedFootball, ...espnRes.finishedFootball, ...oldbRes.finishedFootball],
    sourceCounts: {
      livescore: lsRes.active.length,
      espn: espnRes.active.length,
      openligadb: oldbRes.active.length,
      thesportsdb: tsdbActive.length
    }
  };
  cachedFreeFeeds = {
    expiresAt: Date.now() + 75e3,
    data
  };
  return data;
}

// serverAstroPay.ts
import crypto4 from "crypto";
function resolveAstroPayBaseUrl(configuredUrl, env) {
  const clean = String(configuredUrl || "").trim().replace(/\/+$/, "");
  if (clean && clean.startsWith("https://")) {
    return clean;
  }
  return env === "production" ? "https://onetouch-api.astropay.com" : "https://onetouch-api-sandbox.astropay.com";
}
function signAstroPayBody(rawBody, secretKey) {
  return crypto4.createHmac("sha256", String(secretKey || "").trim()).update(rawBody).digest("hex");
}
function verifyAstroPayWebhookSignature(params) {
  const secret = String(params.secretKey || "").trim();
  const provided = String(params.signatureHeader || "").trim().toLowerCase();
  if (!secret) {
    return { valid: false, rejected: false };
  }
  if (!provided) {
    return { valid: false, rejected: true };
  }
  const expected = signAstroPayBody(params.rawPayload, secret).toLowerCase();
  try {
    const a = Buffer.from(provided, "utf8");
    const b = Buffer.from(expected, "utf8");
    if (a.length !== b.length) return { valid: false, rejected: true };
    const matched = crypto4.timingSafeEqual(a, b);
    return { valid: matched, rejected: !matched };
  } catch {
    return { valid: false, rejected: true };
  }
}
function normalizeAstroPayStatus(rawStatus) {
  const upper = String(rawStatus || "").trim().toUpperCase();
  if (upper === "APPROVED" || upper === "COMPLETED" || upper === "PAID" || upper === "SUCCESS" || upper === "SUCCESSFUL") {
    return "approved";
  }
  if (upper === "CANCELLED" || upper === "CANCELED" || upper === "REJECTED" || upper === "FAILED" || upper === "EXPIRED" || upper === "ERROR") {
    return "failed";
  }
  return "pending";
}
function parseAstroPayCallbackPayload(input) {
  const raw = input && typeof input === "object" ? input : {};
  const merchantRef = String(
    raw.merchant_deposit_id || raw.merchant_cashout_id || raw.partner_deposit_id || raw.external_id || ""
  ).trim();
  const providerRef = String(
    raw.deposit_external_id || raw.cashout_external_id || raw.deposit_id || raw.cashout_id || raw.id || ""
  ).trim();
  const statusRaw = String(raw.status || raw.state || "").trim().toUpperCase();
  const parsedAmount = Number(raw.amount);
  const currency = String(raw.currency || "").trim().toUpperCase() || void 0;
  return {
    merchantRef,
    providerRef,
    statusRaw,
    statusNormalized: normalizeAstroPayStatus(statusRaw),
    amount: Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : void 0,
    currency,
    raw
  };
}
async function initAstroPayDeposit(params) {
  const endpointPath = params.depositPath && params.depositPath.startsWith("/") ? params.depositPath : "/merchant/v1/deposit/init";
  const payload = {
    amount: Number(params.amount.toFixed(2)),
    currency: String(params.currency || "USD").toUpperCase().slice(0, 3),
    country: String(params.country || "KE").toUpperCase().slice(0, 2),
    merchant_deposit_id: params.merchantDepositId,
    callback_url: params.callbackUrl,
    redirect_url: params.redirectUrl,
    description: (params.description || "SWARI SHOP").slice(0, 64),
    user: {
      merchant_user_id: params.merchantUserId
    }
  };
  const bodyStr = JSON.stringify(payload);
  const signature = signAstroPayBody(bodyStr, params.secretKey);
  try {
    const resp = await fetch(`${params.baseUrl}${endpointPath}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "Merchant-Gateway-Api-Key": params.apiKey,
        Signature: signature
      },
      body: bodyStr,
      signal: AbortSignal.timeout(15e3)
    });
    const json = await resp.json().catch(() => ({}));
    const checkoutUrl = String(
      json.url || json.payment_url || json.redirect_url || json.checkout_url || ""
    ).trim();
    const depositId = String(
      json.deposit_external_id || json.deposit_id || json.id || params.merchantDepositId
    ).trim();
    if (!resp.ok || !checkoutUrl) {
      const errMsg = String(
        json.description || json.message || json.error || `AstroPay could not start deposit (HTTP ${resp.status}).`
      );
      return { ok: false, error: errMsg, httpStatus: resp.status, raw: json };
    }
    return {
      ok: true,
      depositId,
      url: checkoutUrl,
      status: String(json.status || "PENDING").toUpperCase(),
      raw: json,
      httpStatus: resp.status
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "AstroPay connection failed."
    };
  }
}
async function initAstroPayCashout(params) {
  const endpointPath = params.withdrawPath && params.withdrawPath.startsWith("/") ? params.withdrawPath : "/merchant/v2/cashout/init";
  const payload = {
    amount: Number(params.amount.toFixed(2)),
    currency: String(params.currency || "USD").toUpperCase().slice(0, 3),
    country: String(params.country || "KE").toUpperCase().slice(0, 2),
    merchant_cashout_id: params.merchantCashoutId,
    callback_url: params.callbackUrl,
    description: "SWARI SHOP Payout",
    user: {
      merchant_user_id: params.merchantUserId,
      ...params.phone ? { phone: params.phone } : {}
    }
  };
  const bodyStr = JSON.stringify(payload);
  const signature = signAstroPayBody(bodyStr, params.secretKey);
  try {
    const resp = await fetch(`${params.baseUrl}${endpointPath}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "Merchant-Gateway-Api-Key": params.apiKey,
        Signature: signature
      },
      body: bodyStr,
      signal: AbortSignal.timeout(15e3)
    });
    const json = await resp.json().catch(() => ({}));
    const cashoutId = String(
      json.cashout_external_id || json.cashout_id || json.id || params.merchantCashoutId
    ).trim();
    if (!resp.ok) {
      const errMsg = String(
        json.description || json.message || json.error || `AstroPay cashout failed (HTTP ${resp.status}).`
      );
      return { ok: false, error: errMsg, httpStatus: resp.status, raw: json };
    }
    return {
      ok: true,
      cashoutId,
      status: String(json.status || "PENDING").toUpperCase(),
      raw: json,
      httpStatus: resp.status
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "AstroPay cashout connection failed."
    };
  }
}
async function checkAstroPayDepositStatus(params) {
  const safeId = encodeURIComponent(params.depositExternalId);
  const signature = signAstroPayBody("", params.secretKey);
  try {
    const resp = await fetch(`${params.baseUrl}/merchant/v1/deposit/${safeId}/status`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "Merchant-Gateway-Api-Key": params.apiKey,
        Signature: signature
      },
      signal: AbortSignal.timeout(12e3)
    });
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return {
        ok: false,
        error: String(json.message || json.description || `HTTP ${resp.status}`),
        raw: json
      };
    }
    const amt = Number(json.amount);
    return {
      ok: true,
      status: String(json.status || "PENDING").toUpperCase(),
      amount: Number.isFinite(amt) && amt > 0 ? amt : void 0,
      currency: String(json.currency || "").toUpperCase() || void 0,
      raw: json
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "AstroPay status check failed."
    };
  }
}

// serverWalletLedger.ts
import crypto5 from "node:crypto";
import fs7 from "node:fs";
import path7 from "node:path";
function toMinorUnits(amount) {
  if (!Number.isFinite(amount)) return NaN;
  return Math.round(amount * 100);
}
function fromMinorUnits(cents) {
  return Number((Math.trunc(cents) / 100).toFixed(2));
}
var WalletLedgerEngine = class {
  constructor(options) {
    this.entries = [];
    this.byIdempotencyKey = /* @__PURE__ */ new Map();
    this.balancesCents = /* @__PURE__ */ new Map();
    this.locks = /* @__PURE__ */ new Map();
    this.filePath = options?.filePath || path7.resolve(process.cwd(), ".data", "wallet_ledger_v2.json");
    this.persistEnabled = options?.persist !== false;
    if (this.persistEnabled) {
      this.loadFromDisk();
    }
  }
  loadFromDisk() {
    try {
      if (!fs7.existsSync(this.filePath)) return;
      const raw = fs7.readFileSync(this.filePath, "utf8");
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;
      this.entries = [];
      this.byIdempotencyKey.clear();
      this.balancesCents.clear();
      for (const e of parsed) {
        if (!e || !e.id || !e.uid || !e.idempotencyKey) continue;
        this.entries.push(e);
        this.byIdempotencyKey.set(e.idempotencyKey, e);
        if (e.status === "completed" || e.status === "reversed") {
          const prev = this.balancesCents.get(e.uid) || 0;
          this.balancesCents.set(e.uid, prev + Math.trunc(e.deltaCents || 0));
        }
      }
    } catch {
    }
  }
  persist() {
    if (!this.persistEnabled) return;
    try {
      const dir = path7.dirname(this.filePath);
      if (!fs7.existsSync(dir)) fs7.mkdirSync(dir, { recursive: true });
      const tmp = `${this.filePath}.tmp`;
      fs7.writeFileSync(tmp, JSON.stringify(this.entries), "utf8");
      fs7.renameSync(tmp, this.filePath);
    } catch {
    }
  }
  async withUidLock(uid, fn) {
    const prev = this.locks.get(uid) || Promise.resolve();
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    const chained = prev.then(() => gate);
    this.locks.set(uid, chained);
    try {
      await prev;
      return await fn();
    } finally {
      release();
      if (this.locks.get(uid) === chained) {
        this.locks.delete(uid);
      }
    }
  }
  getBalanceCents(uid) {
    return this.balancesCents.get(uid) || 0;
  }
  getBalance(uid) {
    return fromMinorUnits(this.getBalanceCents(uid));
  }
  hasEntries(uid) {
    return this.entries.some((e) => e.uid === uid);
  }
  appendEntry(entry) {
    const full = {
      ...entry,
      id: `ltx_${Date.now().toString(36)}_${crypto5.randomBytes(4).toString("hex")}`,
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      amount: fromMinorUnits(entry.amountCents),
      previousBalance: fromMinorUnits(entry.previousBalanceCents),
      newBalance: fromMinorUnits(entry.newBalanceCents)
    };
    this.entries.push(full);
    this.byIdempotencyKey.set(full.idempotencyKey, full);
    if (full.status === "completed" || full.status === "reversed") {
      this.balancesCents.set(full.uid, full.newBalanceCents);
    }
    this.persist();
    return full;
  }
  async seedOpeningBalance(params) {
    return this.withUidLock(params.uid, () => {
      const key = `opening:${params.uid}`;
      const existing = this.byIdempotencyKey.get(key);
      if (existing) {
        const cur = this.getBalanceCents(params.uid);
        return { ok: true, duplicate: true, balanceCents: cur, balance: fromMinorUnits(cur), entry: existing };
      }
      if (this.hasEntries(params.uid)) {
        const cur = this.getBalanceCents(params.uid);
        return { ok: true, duplicate: true, balanceCents: cur, balance: fromMinorUnits(cur) };
      }
      const cents = toMinorUnits(params.balance);
      if (!Number.isFinite(cents) || cents <= 0) {
        return { ok: true, balanceCents: 0, balance: 0 };
      }
      const entry = this.appendEntry({
        uid: params.uid,
        type: "admin_adjustment",
        deltaCents: cents,
        amountCents: cents,
        previousBalanceCents: 0,
        newBalanceCents: cents,
        status: "completed",
        reference: params.reference || "MIGRATION_OPENING_BALANCE",
        idempotencyKey: key,
        reason: "One-time opening balance migration from existing wallet record",
        actor: params.actor || "system:migration"
      });
      return { ok: true, balanceCents: cents, balance: fromMinorUnits(cents), entry };
    });
  }
  async recordVerifiedDeposit(params) {
    return this.withUidLock(params.uid, () => {
      const amountCents = toMinorUnits(params.amount);
      if (!Number.isFinite(amountCents) || amountCents <= 0 || amountCents > 5e9) {
        return {
          ok: false,
          code: "invalid_amount",
          balanceCents: this.getBalanceCents(params.uid),
          balance: this.getBalance(params.uid),
          error: "Deposit amount must be greater than zero."
        };
      }
      const ref = String(params.reference || "").trim();
      const key = `deposit:${ref}`;
      const existing = this.byIdempotencyKey.get(key);
      if (existing) {
        const cur = this.getBalanceCents(params.uid);
        return { ok: true, duplicate: true, balanceCents: cur, balance: fromMinorUnits(cur), entry: existing };
      }
      const prev = this.getBalanceCents(params.uid);
      const next = prev + amountCents;
      const entry = this.appendEntry({
        uid: params.uid,
        type: "deposit",
        deltaCents: amountCents,
        amountCents,
        previousBalanceCents: prev,
        newBalanceCents: next,
        status: "completed",
        reference: ref,
        idempotencyKey: key,
        reason: params.reason || "Verified payment provider deposit",
        actor: params.actor || "provider:webhook"
      });
      return { ok: true, balanceCents: next, balance: fromMinorUnits(next), entry };
    });
  }
  async recordNonCompletedDeposit(params) {
    return this.withUidLock(params.uid, () => {
      const amountCents = Math.max(0, toMinorUnits(params.amount) || 0);
      const ref = String(params.reference || "").trim();
      const key = `deposit_${params.status}:${ref}`;
      const existing = this.byIdempotencyKey.get(key);
      const cur = this.getBalanceCents(params.uid);
      if (existing) {
        return { ok: true, duplicate: true, balanceCents: cur, balance: fromMinorUnits(cur), entry: existing };
      }
      const entry = this.appendEntry({
        uid: params.uid,
        type: "deposit",
        deltaCents: 0,
        amountCents,
        previousBalanceCents: cur,
        newBalanceCents: cur,
        status: params.status,
        reference: ref,
        idempotencyKey: key,
        reason: params.reason || `Deposit ${params.status} (no balance credited)`,
        actor: params.actor || "provider:webhook"
      });
      return { ok: true, balanceCents: cur, balance: fromMinorUnits(cur), entry };
    });
  }
  async deductBetStake(params) {
    return this.withUidLock(params.uid, () => {
      const stakeCents = toMinorUnits(params.stake);
      if (!Number.isFinite(stakeCents) || stakeCents <= 0) {
        return {
          ok: false,
          code: "invalid_amount",
          balanceCents: this.getBalanceCents(params.uid),
          balance: this.getBalance(params.uid),
          error: "Stake amount must be greater than zero."
        };
      }
      const ref = String(params.betId || "").trim();
      const key = `stake:${ref}`;
      const existing = this.byIdempotencyKey.get(key);
      if (existing) {
        const cur = this.getBalanceCents(params.uid);
        return { ok: true, duplicate: true, balanceCents: cur, balance: fromMinorUnits(cur), entry: existing };
      }
      const prev = this.getBalanceCents(params.uid);
      if (prev < stakeCents) {
        return {
          ok: false,
          code: "insufficient_balance",
          balanceCents: prev,
          balance: fromMinorUnits(prev),
          error: `Insufficient balance. Available KSh ${fromMinorUnits(prev).toFixed(2)}.`
        };
      }
      const next = prev - stakeCents;
      const entry = this.appendEntry({
        uid: params.uid,
        type: "stake",
        deltaCents: -stakeCents,
        amountCents: stakeCents,
        previousBalanceCents: prev,
        newBalanceCents: next,
        status: "completed",
        reference: ref,
        idempotencyKey: key,
        reason: params.reason || "Bet stake deduction",
        actor: params.actor || params.uid
      });
      return { ok: true, balanceCents: next, balance: fromMinorUnits(next), entry };
    });
  }
  async settleBetWin(params) {
    return this.withUidLock(params.uid, () => {
      const payoutCents = toMinorUnits(params.payout);
      if (!Number.isFinite(payoutCents) || payoutCents <= 0) {
        return {
          ok: false,
          code: "invalid_amount",
          balanceCents: this.getBalanceCents(params.uid),
          balance: this.getBalance(params.uid),
          error: "Winning payout must be greater than zero."
        };
      }
      const ref = String(params.betId || "").trim();
      const key = `win:${ref}`;
      const existing = this.byIdempotencyKey.get(key);
      if (existing) {
        const cur = this.getBalanceCents(params.uid);
        return { ok: true, duplicate: true, balanceCents: cur, balance: fromMinorUnits(cur), entry: existing };
      }
      const prev = this.getBalanceCents(params.uid);
      const next = prev + payoutCents;
      const entry = this.appendEntry({
        uid: params.uid,
        type: "win",
        deltaCents: payoutCents,
        amountCents: payoutCents,
        previousBalanceCents: prev,
        newBalanceCents: next,
        status: "completed",
        reference: ref,
        idempotencyKey: key,
        reason: params.reason || "Verified winning bet payout",
        actor: params.actor || "system:settlement"
      });
      return { ok: true, balanceCents: next, balance: fromMinorUnits(next), entry };
    });
  }
  async settleBetLoss(params) {
    return this.withUidLock(params.uid, () => {
      const stakeCents = Math.max(0, toMinorUnits(params.stake) || 0);
      const ref = String(params.betId || "").trim();
      const key = `loss:${ref}`;
      const existing = this.byIdempotencyKey.get(key);
      const cur = this.getBalanceCents(params.uid);
      if (existing) {
        return { ok: true, duplicate: true, balanceCents: cur, balance: fromMinorUnits(cur), entry: existing };
      }
      const entry = this.appendEntry({
        uid: params.uid,
        type: "loss_settlement",
        deltaCents: 0,
        amountCents: stakeCents,
        previousBalanceCents: cur,
        newBalanceCents: cur,
        status: "completed",
        reference: ref,
        idempotencyKey: key,
        reason: params.reason || "Settled losing bet (stake retained, zero payout)",
        actor: params.actor || "system:settlement"
      });
      return { ok: true, balanceCents: cur, balance: fromMinorUnits(cur), entry };
    });
  }
  async refundBet(params) {
    return this.withUidLock(params.uid, () => {
      const amountCents = toMinorUnits(params.amount);
      if (!Number.isFinite(amountCents) || amountCents <= 0) {
        return {
          ok: false,
          code: "invalid_amount",
          balanceCents: this.getBalanceCents(params.uid),
          balance: this.getBalance(params.uid),
          error: "Refund amount must be greater than zero."
        };
      }
      const cleanReason = String(params.reason || "").trim();
      if (cleanReason.length < 3) {
        return {
          ok: false,
          code: "reason_required",
          balanceCents: this.getBalanceCents(params.uid),
          balance: this.getBalance(params.uid),
          error: "A reason is required for refunds."
        };
      }
      const ref = String(params.betId || "").trim();
      const key = `refund:${ref}`;
      const existing = this.byIdempotencyKey.get(key);
      if (existing) {
        const cur = this.getBalanceCents(params.uid);
        return { ok: true, duplicate: true, balanceCents: cur, balance: fromMinorUnits(cur), entry: existing };
      }
      const prev = this.getBalanceCents(params.uid);
      const next = prev + amountCents;
      const entry = this.appendEntry({
        uid: params.uid,
        type: "refund",
        deltaCents: amountCents,
        amountCents,
        previousBalanceCents: prev,
        newBalanceCents: next,
        status: "completed",
        reference: ref,
        idempotencyKey: key,
        reason: cleanReason,
        actor: params.actor || "system:refund"
      });
      return { ok: true, balanceCents: next, balance: fromMinorUnits(next), entry };
    });
  }
  async deductWithdrawal(params) {
    return this.withUidLock(params.uid, () => {
      const amountCents = toMinorUnits(params.amount);
      if (!Number.isFinite(amountCents) || amountCents <= 0) {
        return {
          ok: false,
          code: "invalid_amount",
          balanceCents: this.getBalanceCents(params.uid),
          balance: this.getBalance(params.uid),
          error: "Withdrawal amount must be greater than zero."
        };
      }
      const ref = String(params.reference || "").trim();
      const key = `withdrawal:${ref}`;
      const existing = this.byIdempotencyKey.get(key);
      if (existing) {
        const cur = this.getBalanceCents(params.uid);
        return { ok: true, duplicate: true, balanceCents: cur, balance: fromMinorUnits(cur), entry: existing };
      }
      const prev = this.getBalanceCents(params.uid);
      if (prev < amountCents) {
        return {
          ok: false,
          code: "insufficient_balance",
          balanceCents: prev,
          balance: fromMinorUnits(prev),
          error: `Insufficient balance for withdrawal. Available KSh ${fromMinorUnits(prev).toFixed(2)}.`
        };
      }
      const next = prev - amountCents;
      const entry = this.appendEntry({
        uid: params.uid,
        type: "withdrawal",
        deltaCents: -amountCents,
        amountCents,
        previousBalanceCents: prev,
        newBalanceCents: next,
        status: "completed",
        reference: ref,
        idempotencyKey: key,
        reason: params.reason || "Wallet withdrawal",
        actor: params.actor || params.uid
      });
      return { ok: true, balanceCents: next, balance: fromMinorUnits(next), entry };
    });
  }
  async adminAdjust(params) {
    return this.withUidLock(params.uid, () => {
      const deltaCents = toMinorUnits(params.delta);
      if (!Number.isFinite(deltaCents) || deltaCents === 0) {
        return {
          ok: false,
          code: "invalid_amount",
          balanceCents: this.getBalanceCents(params.uid),
          balance: this.getBalance(params.uid),
          error: "Adjustment amount must be non-zero."
        };
      }
      const cleanReason = String(params.reason || "").trim();
      if (cleanReason.length < 4) {
        return {
          ok: false,
          code: "reason_required",
          balanceCents: this.getBalanceCents(params.uid),
          balance: this.getBalance(params.uid),
          error: "Enter a clear reason (at least 4 characters) for every manual wallet adjustment."
        };
      }
      const key = params.idempotencyKey || `admin_adj:${params.reference}`;
      const existing = this.byIdempotencyKey.get(key);
      if (existing) {
        const cur = this.getBalanceCents(params.uid);
        return { ok: true, duplicate: true, balanceCents: cur, balance: fromMinorUnits(cur), entry: existing };
      }
      const prev = this.getBalanceCents(params.uid);
      const next = prev + deltaCents;
      if (next < 0) {
        return {
          ok: false,
          code: "insufficient_balance",
          balanceCents: prev,
          balance: fromMinorUnits(prev),
          error: `Cannot deduct KSh ${fromMinorUnits(Math.abs(deltaCents)).toFixed(2)}. Available KSh ${fromMinorUnits(prev).toFixed(2)}.`
        };
      }
      const entry = this.appendEntry({
        uid: params.uid,
        type: "admin_adjustment",
        deltaCents,
        amountCents: Math.abs(deltaCents),
        previousBalanceCents: prev,
        newBalanceCents: next,
        status: "completed",
        reference: params.reference,
        idempotencyKey: key,
        reason: cleanReason,
        actor: params.actor
      });
      return { ok: true, balanceCents: next, balance: fromMinorUnits(next), entry };
    });
  }
  async reverseEntry(params) {
    return this.withUidLock(params.uid, () => {
      const cleanReason = String(params.reason || "").trim();
      if (cleanReason.length < 4) {
        return {
          ok: false,
          code: "reason_required",
          balanceCents: this.getBalanceCents(params.uid),
          balance: this.getBalance(params.uid),
          error: "Enter a clear reason (at least 4 characters) for every reversal."
        };
      }
      const orig = params.originalIdempotencyKey ? this.byIdempotencyKey.get(params.originalIdempotencyKey) : this.entries.find((e) => e.id === params.originalEntryId && e.uid === params.uid);
      if (!orig || orig.uid !== params.uid) {
        return {
          ok: false,
          code: "not_found",
          balanceCents: this.getBalanceCents(params.uid),
          balance: this.getBalance(params.uid),
          error: "Original ledger entry not found."
        };
      }
      const revKey = `reversal:${orig.id}`;
      const existingRev = this.byIdempotencyKey.get(revKey);
      if (existingRev) {
        const cur = this.getBalanceCents(params.uid);
        return { ok: true, duplicate: true, balanceCents: cur, balance: fromMinorUnits(cur), entry: existingRev };
      }
      const prev = this.getBalanceCents(params.uid);
      const revDelta = -orig.deltaCents;
      const next = prev + revDelta;
      if (next < 0) {
        return {
          ok: false,
          code: "insufficient_balance",
          balanceCents: prev,
          balance: fromMinorUnits(prev),
          error: `Reversal would create a negative balance (available KSh ${fromMinorUnits(prev).toFixed(2)}).`
        };
      }
      const entry = this.appendEntry({
        uid: params.uid,
        type: "reversal",
        deltaCents: revDelta,
        amountCents: Math.abs(revDelta),
        previousBalanceCents: prev,
        newBalanceCents: next,
        status: "completed",
        reference: orig.reference,
        idempotencyKey: revKey,
        reason: cleanReason,
        actor: params.actor,
        reversesEntryId: orig.id
      });
      return { ok: true, balanceCents: next, balance: fromMinorUnits(next), entry };
    });
  }
  getEntriesForUser(uid, limit = 100) {
    return this.entries.filter((e) => e.uid === uid).slice(-limit).reverse();
  }
  getFinancialSummary(walletBalances, recentLimit = 120) {
    let totalDepositsCents = 0;
    let totalStakesCents = 0;
    let totalLosingStakesCents = 0;
    let totalWinningsCents = 0;
    let totalRefundsCents = 0;
    let totalWithdrawalsCents = 0;
    let totalAdminAdjCents = 0;
    let totalReversalsCents = 0;
    let pendingPaymentsCount = 0;
    let pendingPaymentsCents = 0;
    let failedTransactionsCount = 0;
    let failedTransactionsCents = 0;
    for (const e of this.entries) {
      if (e.status === "pending") {
        pendingPaymentsCount += 1;
        pendingPaymentsCents += e.amountCents;
        continue;
      }
      if (e.status === "failed") {
        failedTransactionsCount += 1;
        failedTransactionsCents += e.amountCents;
        continue;
      }
      if (e.type === "deposit") totalDepositsCents += e.deltaCents;
      else if (e.type === "stake") totalStakesCents += Math.abs(e.deltaCents);
      else if (e.type === "loss_settlement") totalLosingStakesCents += e.amountCents;
      else if (e.type === "win") totalWinningsCents += e.deltaCents;
      else if (e.type === "refund") totalRefundsCents += e.deltaCents;
      else if (e.type === "withdrawal") totalWithdrawalsCents += Math.abs(e.deltaCents);
      else if (e.type === "admin_adjustment") totalAdminAdjCents += e.deltaCents;
      else if (e.type === "reversal") totalReversalsCents += e.deltaCents;
    }
    const allUids = /* @__PURE__ */ new Set([
      ...Array.from(this.balancesCents.keys()),
      ...Array.from(walletBalances.keys())
    ]);
    let totalCustomerBalancesCents = 0;
    let totalLedgerBalancesCents = 0;
    const discrepancies = [];
    for (const uid of allUids) {
      const ledgerCents = this.getBalanceCents(uid);
      const walletCents = toMinorUnits(walletBalances.get(uid) || 0) || 0;
      totalLedgerBalancesCents += ledgerCents;
      totalCustomerBalancesCents += walletCents;
      const diff = walletCents - ledgerCents;
      if (diff !== 0) {
        discrepancies.push({
          uid,
          ledgerBalanceCents: ledgerCents,
          walletBalanceCents: walletCents,
          discrepancyCents: diff,
          ledgerBalance: fromMinorUnits(ledgerCents),
          walletBalance: fromMinorUnits(walletCents),
          discrepancy: fromMinorUnits(diff)
        });
      }
    }
    return {
      totalVerifiedDeposits: fromMinorUnits(totalDepositsCents),
      totalStakesPlaced: fromMinorUnits(totalStakesCents),
      totalLosingStakes: fromMinorUnits(totalLosingStakesCents),
      totalVerifiedWinnings: fromMinorUnits(totalWinningsCents),
      totalRefunds: fromMinorUnits(totalRefundsCents),
      totalWithdrawals: fromMinorUnits(totalWithdrawalsCents),
      totalAdminAdjustments: fromMinorUnits(totalAdminAdjCents),
      totalReversals: fromMinorUnits(totalReversalsCents),
      totalCustomerBalances: fromMinorUnits(totalCustomerBalancesCents),
      totalLedgerBalances: fromMinorUnits(totalLedgerBalancesCents),
      pendingPaymentsCount,
      pendingPaymentsAmount: fromMinorUnits(pendingPaymentsCents),
      failedTransactionsCount,
      failedTransactionsAmount: fromMinorUnits(failedTransactionsCents),
      discrepancyCount: discrepancies.length,
      totalDiscrepancy: fromMinorUnits(totalCustomerBalancesCents - totalLedgerBalancesCents),
      discrepancies,
      entryCount: this.entries.length,
      recentEntries: this.entries.slice(-recentLimit).reverse()
    };
  }
};

// serverDurableWallet.ts
import crypto6 from "node:crypto";
function wrapFirestoreAdmin(db) {
  return {
    doc(docPath) {
      const ref = db.doc(docPath);
      return {
        path: docPath,
        async get() {
          const snap = await ref.get();
          return { exists: snap.exists, data: () => snap.data() };
        },
        set(data, opts) {
          return opts ? ref.set(data, opts) : ref.set(data);
        },
        update(data) {
          return ref.update(data);
        }
      };
    },
    runTransaction(fn) {
      return db.runTransaction(async (fsTx) => {
        const wrapped = {
          async get(docRef) {
            const snap = await fsTx.get(db.doc(docRef.path));
            return { exists: snap.exists, data: () => snap.data() };
          },
          set(docRef, data, opts) {
            if (opts) {
              fsTx.set(db.doc(docRef.path), data, opts);
            } else {
              fsTx.set(db.doc(docRef.path), data);
            }
          },
          update(docRef, data) {
            fsTx.update(db.doc(docRef.path), data);
          }
        };
        return fn(wrapped);
      });
    },
    async listSubcollection(parentDocPath, subcollectionName, limitCount = 100) {
      const snap = await db.doc(parentDocPath).collection(subcollectionName).orderBy("createdAt", "desc").limit(limitCount).get();
      return snap.docs.map((d) => d.data());
    }
  };
}
var MAX_AMOUNT_CENTS = 5e9;
var VALID_CURRENCY = "KES";
function majorToCentsSafe(amount) {
  if (!Number.isFinite(amount)) return NaN;
  const rounded = Math.round(amount * 100);
  if (!Number.isSafeInteger(rounded)) return NaN;
  return rounded;
}
function centsToMajor(cents) {
  if (!Number.isFinite(cents)) return 0;
  return Number((Math.trunc(cents) / 100).toFixed(2));
}
function isValidMinorAmount(cents, allowZero = false) {
  if (!Number.isSafeInteger(cents)) return false;
  if (allowZero ? cents < 0 : cents <= 0) return false;
  return cents <= MAX_AMOUNT_CENTS;
}
function hashKey(raw) {
  return crypto6.createHash("sha256").update(raw).digest("hex").slice(0, 48);
}
function makeTxId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${crypto6.randomBytes(5).toString("hex")}`;
}
function normalizeDocId(raw) {
  return String(raw || "").trim().replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120);
}
function defaultAccount(uid, nowIso, currency = VALID_CURRENCY) {
  return {
    uid,
    currency,
    availableBalance: 0,
    reservedBalance: 0,
    fakeBalance: 0,
    totalDeposits: 0,
    totalWithdrawals: 0,
    totalStakes: 0,
    totalWinnings: 0,
    accountVersion: 0,
    migrationStatus: "initialized",
    createdAt: nowIso,
    updatedAt: nowIso
  };
}
function parseAccount(uid, raw, nowIso) {
  if (!raw) return defaultAccount(uid, nowIso);
  const toSafeInt = (v) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(MAX_AMOUNT_CENTS * 10, Math.trunc(n)));
  };
  return {
    uid: String(raw.uid || uid),
    currency: String(raw.currency || VALID_CURRENCY).toUpperCase(),
    availableBalance: toSafeInt(raw.availableBalance),
    reservedBalance: toSafeInt(raw.reservedBalance),
    fakeBalance: toSafeInt(raw.fakeBalance),
    totalDeposits: toSafeInt(raw.totalDeposits),
    totalWithdrawals: toSafeInt(raw.totalWithdrawals),
    totalStakes: toSafeInt(raw.totalStakes),
    totalWinnings: toSafeInt(raw.totalWinnings),
    accountVersion: toSafeInt(raw.accountVersion),
    migrationStatus: raw.migrationStatus === "migrated" ? "migrated" : "initialized",
    ...raw.migrationSource ? { migrationSource: String(raw.migrationSource) } : {},
    welcomeBonusClaimed: Boolean(raw.welcomeBonusClaimed),
    welcomeBonusAmountCents: toSafeInt(raw.welcomeBonusAmountCents),
    casinoWagerProgressCents: toSafeInt(raw.casinoWagerProgressCents),
    casinoWagerRequiredCents: toSafeInt(raw.casinoWagerRequiredCents),
    createdAt: typeof raw.createdAt === "string" && raw.createdAt ? raw.createdAt : nowIso,
    updatedAt: typeof raw.updatedAt === "string" && raw.updatedAt ? raw.updatedAt : nowIso
  };
}
var DurableWalletService = class {
  constructor(options) {
    this.getPrimaryAdapter = options.getPrimaryAdapter;
    this.onCommittedMirror = options.onCommittedMirror;
    this.logMirrorFailure = options.logMirrorFailure;
  }
  async requireDb() {
    const adapter = await this.getPrimaryAdapter();
    return adapter || null;
  }
  scheduleMirror(account, entry) {
    if (!this.onCommittedMirror) return;
    Promise.resolve().then(() => this.onCommittedMirror(account, entry)).catch((err) => {
      if (this.logMirrorFailure) {
        this.logMirrorFailure(account.uid, err);
      } else {
        console.error(`[durable-wallet] mirror_failed uid=${account.uid}:`, err instanceof Error ? err.message : err);
      }
    });
  }
  unavailable() {
    return {
      ok: false,
      code: "primary_db_unavailable",
      error: "Primary Firestore database credentials are not configured on the server. Set FIREBASE_SERVICE_ACCOUNT_JSON before processing financial writes."
    };
  }
  async isAvailable() {
    return Boolean(await this.requireDb());
  }
  async getAccount(uid) {
    const cleanUid = normalizeDocId(uid);
    if (!cleanUid) return { ok: false, code: "unauthorized", error: "Invalid user ID." };
    const db = await this.requireDb();
    if (!db) return this.unavailable();
    const snap = await db.doc(`walletAccounts/${cleanUid}`).get();
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    return { ok: true, account: parseAccount(cleanUid, snap.exists ? snap.data() : void 0, nowIso) };
  }
  async listLedger(uid, limitCount = 100) {
    const cleanUid = normalizeDocId(uid);
    if (!cleanUid) return { ok: false, entries: [], error: "Invalid user ID." };
    const db = await this.requireDb();
    if (!db) return { ok: false, entries: [], error: this.unavailable().error };
    if (!db.listSubcollection) return { ok: true, entries: [] };
    const rows = await db.listSubcollection(`walletAccounts/${cleanUid}`, "ledger", Math.min(250, Math.max(1, limitCount)));
    return { ok: true, entries: rows };
  }
  /**
   * 1. Verified Deposit Credit (atomic, strictly idempotent on BOTH reference and provider receipt).
   */
  async creditVerifiedDeposit(params) {
    const cleanUid = normalizeDocId(params.uid);
    const currency = String(params.currency || VALID_CURRENCY).toUpperCase();
    const reference = String(params.reference || "").trim().slice(0, 120);
    const receipt = String(params.receiptNumber || "").trim().slice(0, 80);
    if (!cleanUid) return { ok: false, code: "unauthorized", error: "Missing user ID." };
    if (currency !== VALID_CURRENCY) return { ok: false, code: "invalid_currency", error: `Unsupported currency: ${currency}` };
    if (!isValidMinorAmount(params.amountCents)) return { ok: false, code: "invalid_amount", error: "Deposit amount must be a positive integer in cents." };
    if (!reference) return { ok: false, code: "invalid_reference", error: "Deposit reference is required." };
    const db = await this.requireDb();
    if (!db) return this.unavailable();
    const idemKey = `deposit:${reference}`;
    const idemRef = db.doc(`walletIdempotency/${hashKey(idemKey)}`);
    const receiptLockRef = receipt ? db.doc(`walletIdempotency/${hashKey(`receipt:${receipt}`)}`) : null;
    const acctRef = db.doc(`walletAccounts/${cleanUid}`);
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const verifiedAt = params.verifiedAt || nowIso;
    const result = await db.runTransaction(async (tx) => {
      const [idemSnap, acctSnap, receiptSnap] = await Promise.all([
        tx.get(idemRef),
        tx.get(acctRef),
        receiptLockRef ? tx.get(receiptLockRef) : Promise.resolve(null)
      ]);
      const current = parseAccount(cleanUid, acctSnap.exists ? acctSnap.data() : void 0, nowIso);
      if (idemSnap.exists) {
        const existingTxId = String(idemSnap.data()?.transactionId || "");
        return { ok: true, duplicate: true, transactionId: existingTxId, account: current };
      }
      if (receiptSnap && receiptSnap.exists) {
        const existingRef = String(receiptSnap.data()?.reference || "");
        if (existingRef && existingRef !== reference) {
          return {
            ok: false,
            code: "already_finalized",
            error: `Provider receipt ${receipt} was already credited under reference ${existingRef}.`,
            account: current
          };
        }
        return { ok: true, duplicate: true, transactionId: String(receiptSnap.data()?.transactionId || ""), account: current };
      }
      const maxWelcomeCents = Math.max(0, Math.trunc(Number(params.grantWelcomeBonusUpToCents) || 0));
      const eligibleBonus = maxWelcomeCents > 0 && !current.welcomeBonusClaimed && current.totalDeposits === 0;
      const bonusCents = eligibleBonus ? Math.min(maxWelcomeCents, params.amountCents) : 0;
      const wagerReqCents = bonusCents > 0 ? Math.max(100, Math.trunc(Number(params.casinoWagerRequiredCents) || 1e6)) : current.casinoWagerRequiredCents || 0;
      const nextAfterDeposit = current.availableBalance + params.amountCents;
      const nextAvailable = nextAfterDeposit + bonusCents;
      if (!Number.isSafeInteger(nextAvailable) || nextAvailable > MAX_AMOUNT_CENTS * 10) {
        return { ok: false, code: "invalid_amount", error: "Deposit exceeds account balance limit.", account: current };
      }
      const txId = makeTxId("dep");
      const bonusTxId = bonusCents > 0 ? makeTxId("wbon") : "";
      const nextAccount = {
        ...current,
        availableBalance: nextAvailable,
        totalDeposits: current.totalDeposits + params.amountCents,
        ...bonusCents > 0 ? {
          welcomeBonusClaimed: true,
          welcomeBonusAmountCents: bonusCents,
          casinoWagerProgressCents: 0,
          casinoWagerRequiredCents: wagerReqCents
        } : {},
        accountVersion: current.accountVersion + (bonusCents > 0 ? 2 : 1),
        updatedAt: nowIso
      };
      const entry = {
        transactionId: txId,
        uid: cleanUid,
        type: "deposit",
        direction: "credit",
        amount: params.amountCents,
        currency,
        balanceBefore: current.availableBalance,
        balanceAfter: nextAfterDeposit,
        reservedBefore: current.reservedBalance,
        reservedAfter: current.reservedBalance,
        reference,
        idempotencyKey: idemKey,
        status: "completed",
        description: String(params.description || `Verified deposit ${receipt || reference}`).slice(0, 180),
        actor: String(params.actor || `provider:${params.provider || "sasapay"}`).slice(0, 80),
        createdAt: nowIso,
        verifiedAt,
        ...receipt ? { receiptNumber: receipt } : {}
      };
      tx.set(acctRef, nextAccount);
      tx.set(db.doc(`walletAccounts/${cleanUid}/ledger/${txId}`), entry);
      if (bonusCents > 0 && bonusTxId) {
        const bonusEntry = {
          transactionId: bonusTxId,
          uid: cleanUid,
          type: "welcome_bonus",
          direction: "credit",
          amount: bonusCents,
          currency,
          balanceBefore: nextAfterDeposit,
          balanceAfter: nextAvailable,
          reservedBefore: current.reservedBalance,
          reservedAfter: current.reservedBalance,
          reference: `wbon_${reference}`,
          idempotencyKey: `welcome_bonus:${cleanUid}`,
          status: "completed",
          description: `100% First-Time Real Bonus (Play KES ${centsToMajor(wagerReqCents).toLocaleString()} Casino to Withdraw)`,
          actor: "promo:welcome_bonus",
          createdAt: nowIso,
          verifiedAt
        };
        tx.set(db.doc(`walletAccounts/${cleanUid}/ledger/${bonusTxId}`), bonusEntry);
      }
      tx.set(idemRef, { uid: cleanUid, transactionId: txId, reference, type: "deposit", createdAt: nowIso });
      if (receiptLockRef) {
        tx.set(receiptLockRef, { uid: cleanUid, transactionId: txId, reference, receiptNumber: receipt, createdAt: nowIso });
      }
      return { ok: true, transactionId: txId, bonusCents, account: nextAccount, ledgerEntry: entry };
    });
    if (result.ok && !result.duplicate && result.account) {
      this.scheduleMirror(result.account, result.ledgerEntry);
    }
    return result;
  }
  /**
   * Record pending or failed deposit (NEVER modifies balance).
   */
  async recordNonCompletedDeposit(params) {
    const cleanUid = normalizeDocId(params.uid);
    const reference = String(params.reference || "").trim().slice(0, 120);
    if (!cleanUid || !reference) return { ok: false, code: "invalid_reference", error: "UID and reference are required." };
    if (!isValidMinorAmount(params.amountCents, true)) return { ok: false, code: "invalid_amount", error: "Invalid deposit amount." };
    const db = await this.requireDb();
    if (!db) return this.unavailable();
    const idemKey = `deposit_${params.status}:${reference}`;
    const idemRef = db.doc(`walletIdempotency/${hashKey(idemKey)}`);
    const acctRef = db.doc(`walletAccounts/${cleanUid}`);
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    return db.runTransaction(async (tx) => {
      const [idemSnap, acctSnap] = await Promise.all([tx.get(idemRef), tx.get(acctRef)]);
      const current = parseAccount(cleanUid, acctSnap.exists ? acctSnap.data() : void 0, nowIso);
      if (idemSnap.exists) {
        return { ok: true, duplicate: true, transactionId: String(idemSnap.data()?.transactionId || ""), account: current };
      }
      const txId = makeTxId(params.status === "pending" ? "depp" : "depf");
      const entry = {
        transactionId: txId,
        uid: cleanUid,
        type: "deposit",
        direction: "none",
        amount: params.amountCents,
        currency: String(params.currency || VALID_CURRENCY).toUpperCase(),
        balanceBefore: current.availableBalance,
        balanceAfter: current.availableBalance,
        reservedBefore: current.reservedBalance,
        reservedAfter: current.reservedBalance,
        reference,
        idempotencyKey: idemKey,
        status: params.status,
        description: String(params.description || `Deposit ${params.status} \u2014 balance unchanged`).slice(0, 180),
        actor: String(params.actor || "provider:sasapay").slice(0, 80),
        createdAt: nowIso
      };
      tx.set(db.doc(`walletAccounts/${cleanUid}/ledger/${txId}`), entry);
      tx.set(idemRef, { uid: cleanUid, transactionId: txId, reference, type: `deposit_${params.status}`, createdAt: nowIso });
      return { ok: true, transactionId: txId, account: current, ledgerEntry: entry };
    });
  }
  /**
   * 2. Atomic Bet Stake Deduction (rejects insufficient funds, blocks duplicate stake).
   */
  async deductBetStake(params) {
    const cleanUid = normalizeDocId(params.uid);
    const betId = String(params.betId || "").trim().slice(0, 120);
    const currency = String(params.currency || VALID_CURRENCY).toUpperCase();
    if (!cleanUid) return { ok: false, code: "unauthorized", error: "Missing user ID." };
    if (currency !== VALID_CURRENCY) return { ok: false, code: "invalid_currency", error: `Unsupported currency: ${currency}` };
    if (!isValidMinorAmount(params.stakeCents)) return { ok: false, code: "invalid_amount", error: "Stake must be greater than zero." };
    if (!betId) return { ok: false, code: "invalid_reference", error: "Bet reference is required." };
    const db = await this.requireDb();
    if (!db) return this.unavailable();
    const idemKey = `stake:${cleanUid}:${betId}`;
    const idemRef = db.doc(`walletIdempotency/${hashKey(idemKey)}`);
    const acctRef = db.doc(`walletAccounts/${cleanUid}`);
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const result = await db.runTransaction(async (tx) => {
      const [idemSnap, acctSnap] = await Promise.all([tx.get(idemRef), tx.get(acctRef)]);
      const current = parseAccount(cleanUid, acctSnap.exists ? acctSnap.data() : void 0, nowIso);
      if (idemSnap.exists) {
        return { ok: true, duplicate: true, transactionId: String(idemSnap.data()?.transactionId || ""), account: current };
      }
      const useFake = Boolean(params.consumeFakeFirst);
      const fakeAvailable = useFake ? current.fakeBalance : 0;
      if (current.availableBalance + fakeAvailable < params.stakeCents) {
        return {
          ok: false,
          code: "insufficient_balance",
          error: `Insufficient balance. Available KSh ${centsToMajor(current.availableBalance).toFixed(2)}.`,
          account: current
        };
      }
      const fakeUsed = useFake ? Math.min(current.fakeBalance, params.stakeCents) : 0;
      const realUsed = params.stakeCents - fakeUsed;
      const nextAvailable = current.availableBalance - realUsed;
      const nextFake = current.fakeBalance - fakeUsed;
      const nextCasinoWagerProgress = params.isCasinoWager && realUsed > 0 && current.welcomeBonusClaimed && (current.casinoWagerRequiredCents || 0) > 0 ? Math.min(MAX_AMOUNT_CENTS * 10, (current.casinoWagerProgressCents || 0) + realUsed) : current.casinoWagerProgressCents || 0;
      const txId = makeTxId("stk");
      const nextAccount = {
        ...current,
        availableBalance: nextAvailable,
        fakeBalance: nextFake,
        totalStakes: current.totalStakes + params.stakeCents,
        ...current.welcomeBonusClaimed ? { casinoWagerProgressCents: nextCasinoWagerProgress } : {},
        accountVersion: current.accountVersion + 1,
        updatedAt: nowIso
      };
      const entry = {
        transactionId: txId,
        uid: cleanUid,
        type: "stake",
        direction: realUsed > 0 ? "debit" : "none",
        amount: params.stakeCents,
        currency,
        balanceBefore: current.availableBalance,
        balanceAfter: nextAvailable,
        reservedBefore: current.reservedBalance,
        reservedAfter: current.reservedBalance,
        reference: betId,
        idempotencyKey: idemKey,
        status: "completed",
        description: String(params.description || `Bet stake ${betId}`).slice(0, 180),
        actor: String(params.actor || cleanUid).slice(0, 80),
        createdAt: nowIso,
        metadata: {
          realUsedCents: realUsed,
          fakeUsedCents: fakeUsed,
          isCasinoWager: Boolean(params.isCasinoWager)
        }
      };
      tx.set(acctRef, nextAccount);
      tx.set(db.doc(`walletAccounts/${cleanUid}/ledger/${txId}`), entry);
      tx.set(idemRef, { uid: cleanUid, transactionId: txId, reference: betId, type: "stake", createdAt: nowIso });
      return { ok: true, transactionId: txId, account: nextAccount, ledgerEntry: entry };
    });
    if (result.ok && !result.duplicate && result.account) {
      this.scheduleMirror(result.account, result.ledgerEntry);
    }
    return result;
  }
  /**
   * Adjust casino wager progress when a pre-flight casino bet is cancelled & refunded.
   */
  async adjustCasinoWagerProgress(params) {
    const cleanUid = normalizeDocId(params.uid);
    const reference = String(params.reference || "").trim().slice(0, 120);
    if (!cleanUid || !reference) return { ok: false, code: "invalid_reference", error: "UID and reference are required." };
    if (!Number.isSafeInteger(params.deltaCents) || params.deltaCents === 0) {
      return { ok: false, code: "invalid_amount", error: "Delta cents must be non-zero." };
    }
    const db = await this.requireDb();
    if (!db) return this.unavailable();
    const idemRef = db.doc(`walletIdempotency/${hashKey(`wager_adj:${cleanUid}:${reference}`)}`);
    const acctRef = db.doc(`walletAccounts/${cleanUid}`);
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    return db.runTransaction(async (tx) => {
      const [idemSnap, acctSnap] = await Promise.all([tx.get(idemRef), tx.get(acctRef)]);
      const current = parseAccount(cleanUid, acctSnap.exists ? acctSnap.data() : void 0, nowIso);
      if (idemSnap.exists || !current.welcomeBonusClaimed || (current.casinoWagerRequiredCents || 0) <= 0) {
        return { ok: true, duplicate: idemSnap.exists, account: current };
      }
      const nextProgress = Math.max(
        0,
        Math.min(MAX_AMOUNT_CENTS * 10, (current.casinoWagerProgressCents || 0) + params.deltaCents)
      );
      const nextAccount = {
        ...current,
        casinoWagerProgressCents: nextProgress,
        updatedAt: nowIso
      };
      tx.set(acctRef, nextAccount);
      tx.set(idemRef, { uid: cleanUid, reference, deltaCents: params.deltaCents, createdAt: nowIso });
      return { ok: true, account: nextAccount };
    });
  }
  /**
   * 3. Settle Losing Bet (idempotent, zero balance delta — stake remains deducted forever).
   */
  async settleBetLoss(params) {
    const cleanUid = normalizeDocId(params.uid);
    const betId = String(params.betId || "").trim().slice(0, 120);
    if (!cleanUid || !betId) return { ok: false, code: "invalid_reference", error: "UID and betId are required." };
    if (!isValidMinorAmount(params.stakeCents, true)) return { ok: false, code: "invalid_amount", error: "Invalid stake amount." };
    const db = await this.requireDb();
    if (!db) return this.unavailable();
    const settleKey = `settlement:${cleanUid}:${betId}`;
    const settleRef = db.doc(`walletIdempotency/${hashKey(settleKey)}`);
    const acctRef = db.doc(`walletAccounts/${cleanUid}`);
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    return db.runTransaction(async (tx) => {
      const [settleSnap, acctSnap] = await Promise.all([tx.get(settleRef), tx.get(acctRef)]);
      const current = parseAccount(cleanUid, acctSnap.exists ? acctSnap.data() : void 0, nowIso);
      if (settleSnap.exists) {
        return { ok: true, duplicate: true, transactionId: String(settleSnap.data()?.transactionId || ""), account: current };
      }
      const txId = makeTxId("los");
      const entry = {
        transactionId: txId,
        uid: cleanUid,
        type: "loss_settlement",
        direction: "none",
        amount: params.stakeCents,
        currency: current.currency,
        balanceBefore: current.availableBalance,
        balanceAfter: current.availableBalance,
        reservedBefore: current.reservedBalance,
        reservedAfter: current.reservedBalance,
        reference: betId,
        idempotencyKey: settleKey,
        status: "completed",
        description: String(params.description || `Bet ${betId} settled as LOST (stake retained)`).slice(0, 180),
        actor: String(params.actor || "system:settlement").slice(0, 80),
        createdAt: nowIso,
        verifiedAt: nowIso
      };
      tx.set(db.doc(`walletAccounts/${cleanUid}/ledger/${txId}`), entry);
      tx.set(settleRef, { uid: cleanUid, transactionId: txId, reference: betId, outcome: "lost", createdAt: nowIso });
      return { ok: true, transactionId: txId, account: current, ledgerEntry: entry };
    });
  }
  /**
   * 4. Settle Winning Bet Payout (idempotent across ALL settlement outcomes for a betId).
   */
  async creditBetWin(params) {
    const cleanUid = normalizeDocId(params.uid);
    const betId = String(params.betId || "").trim().slice(0, 120);
    const currency = String(params.currency || VALID_CURRENCY).toUpperCase();
    if (!cleanUid || !betId) return { ok: false, code: "invalid_reference", error: "UID and betId are required." };
    if (currency !== VALID_CURRENCY) return { ok: false, code: "invalid_currency", error: `Unsupported currency: ${currency}` };
    if (!isValidMinorAmount(params.payoutCents)) return { ok: false, code: "invalid_amount", error: "Payout must be greater than zero." };
    const db = await this.requireDb();
    if (!db) return this.unavailable();
    const settleKey = `settlement:${cleanUid}:${betId}`;
    const settleRef = db.doc(`walletIdempotency/${hashKey(settleKey)}`);
    const acctRef = db.doc(`walletAccounts/${cleanUid}`);
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const result = await db.runTransaction(async (tx) => {
      const [settleSnap, acctSnap] = await Promise.all([tx.get(settleRef), tx.get(acctRef)]);
      const current = parseAccount(cleanUid, acctSnap.exists ? acctSnap.data() : void 0, nowIso);
      if (settleSnap.exists) {
        return {
          ok: true,
          duplicate: true,
          transactionId: String(settleSnap.data()?.transactionId || ""),
          account: current
        };
      }
      const nextAvailable = current.availableBalance + params.payoutCents;
      const txId = makeTxId("win");
      const nextAccount = {
        ...current,
        availableBalance: nextAvailable,
        totalWinnings: current.totalWinnings + params.payoutCents,
        accountVersion: current.accountVersion + 1,
        updatedAt: nowIso
      };
      const entry = {
        transactionId: txId,
        uid: cleanUid,
        type: "win",
        direction: "credit",
        amount: params.payoutCents,
        currency,
        balanceBefore: current.availableBalance,
        balanceAfter: nextAvailable,
        reservedBefore: current.reservedBalance,
        reservedAfter: current.reservedBalance,
        reference: betId,
        idempotencyKey: settleKey,
        status: "completed",
        description: String(params.description || `Verified win payout for ${betId}`).slice(0, 180),
        actor: String(params.actor || "system:settlement").slice(0, 80),
        createdAt: nowIso,
        verifiedAt: params.verifiedAt || nowIso
      };
      tx.set(acctRef, nextAccount);
      tx.set(db.doc(`walletAccounts/${cleanUid}/ledger/${txId}`), entry);
      tx.set(settleRef, { uid: cleanUid, transactionId: txId, reference: betId, outcome: "won", createdAt: nowIso });
      return { ok: true, transactionId: txId, account: nextAccount, ledgerEntry: entry };
    });
    if (result.ok && !result.duplicate && result.account) {
      this.scheduleMirror(result.account, result.ledgerEntry);
    }
    return result;
  }
  /**
   * 5. Withdrawal Step A: Reserve funds atomically (availableBalance -> reservedBalance).
   */
  async reserveWithdrawal(params) {
    const cleanUid = normalizeDocId(params.uid);
    const reference = String(params.reference || "").trim().slice(0, 120);
    if (!cleanUid || !reference) return { ok: false, code: "invalid_reference", error: "UID and reference are required." };
    if (!isValidMinorAmount(params.totalDebitCents)) return { ok: false, code: "invalid_amount", error: "Withdrawal amount must be greater than zero." };
    const db = await this.requireDb();
    if (!db) return this.unavailable();
    const wKey = `withdrawal:${reference}`;
    const wLockRef = db.doc(`walletIdempotency/${hashKey(wKey)}`);
    const acctRef = db.doc(`walletAccounts/${cleanUid}`);
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const result = await db.runTransaction(async (tx) => {
      const [lockSnap, acctSnap] = await Promise.all([tx.get(wLockRef), tx.get(acctRef)]);
      const current = parseAccount(cleanUid, acctSnap.exists ? acctSnap.data() : void 0, nowIso);
      if (lockSnap.exists) {
        return { ok: true, duplicate: true, transactionId: String(lockSnap.data()?.transactionId || ""), account: current };
      }
      if (current.availableBalance < params.totalDebitCents) {
        return {
          ok: false,
          code: "insufficient_balance",
          error: `Insufficient available real balance. Available KSh ${centsToMajor(current.availableBalance).toFixed(2)}.`,
          account: current
        };
      }
      const nextAvailable = current.availableBalance - params.totalDebitCents;
      const nextReserved = current.reservedBalance + params.totalDebitCents;
      const txId = makeTxId("wdr");
      const nextAccount = {
        ...current,
        availableBalance: nextAvailable,
        reservedBalance: nextReserved,
        accountVersion: current.accountVersion + 1,
        updatedAt: nowIso
      };
      const entry = {
        transactionId: txId,
        uid: cleanUid,
        type: "withdrawal_reserve",
        direction: "debit",
        amount: params.totalDebitCents,
        currency: String(params.currency || VALID_CURRENCY).toUpperCase(),
        balanceBefore: current.availableBalance,
        balanceAfter: nextAvailable,
        reservedBefore: current.reservedBalance,
        reservedAfter: nextReserved,
        reference,
        idempotencyKey: wKey,
        status: "pending",
        description: String(params.description || `Withdrawal reserved (${reference})`).slice(0, 180),
        actor: String(params.actor || cleanUid).slice(0, 80),
        createdAt: nowIso
      };
      tx.set(acctRef, nextAccount);
      tx.set(db.doc(`walletAccounts/${cleanUid}/ledger/${txId}`), entry);
      tx.set(wLockRef, {
        uid: cleanUid,
        transactionId: txId,
        reference,
        amountCents: params.totalDebitCents,
        state: "reserved",
        createdAt: nowIso
      });
      return { ok: true, transactionId: txId, account: nextAccount, ledgerEntry: entry };
    });
    if (result.ok && !result.duplicate && result.account) {
      this.scheduleMirror(result.account, result.ledgerEntry);
    }
    return result;
  }
  /**
   * 6. Withdrawal Step B (Success): Clear reserved funds only after verified provider payout confirmation.
   */
  async confirmWithdrawalPaid(params) {
    const cleanUid = normalizeDocId(params.uid);
    const reference = String(params.reference || "").trim().slice(0, 120);
    if (!cleanUid || !reference) return { ok: false, code: "invalid_reference", error: "UID and reference are required." };
    const db = await this.requireDb();
    if (!db) return this.unavailable();
    const wKey = `withdrawal:${reference}`;
    const wLockRef = db.doc(`walletIdempotency/${hashKey(wKey)}`);
    const acctRef = db.doc(`walletAccounts/${cleanUid}`);
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const result = await db.runTransaction(async (tx) => {
      const [lockSnap, acctSnap] = await Promise.all([tx.get(wLockRef), tx.get(acctRef)]);
      const current = parseAccount(cleanUid, acctSnap.exists ? acctSnap.data() : void 0, nowIso);
      if (!lockSnap.exists) {
        return { ok: false, code: "not_found", error: `No reserved withdrawal found for ${reference}.`, account: current };
      }
      const lock = lockSnap.data();
      if (String(lock.uid || "") !== cleanUid) {
        return { ok: false, code: "unauthorized", error: "Withdrawal belongs to a different user.", account: current };
      }
      const state = String(lock.state || "");
      if (state === "paid") {
        return { ok: true, duplicate: true, transactionId: String(lock.paidTxId || lock.transactionId || ""), account: current };
      }
      if (state === "released") {
        return { ok: false, code: "already_finalized", error: "Withdrawal was already released/failed.", account: current };
      }
      const amountCents = Math.max(0, Math.trunc(Number(lock.amountCents) || 0));
      if (current.reservedBalance < amountCents) {
        return { ok: false, code: "conflict", error: "Reserved balance mismatch during payout confirmation.", account: current };
      }
      const nextReserved = current.reservedBalance - amountCents;
      const txId = makeTxId("wdp");
      const nextAccount = {
        ...current,
        reservedBalance: nextReserved,
        totalWithdrawals: current.totalWithdrawals + amountCents,
        accountVersion: current.accountVersion + 1,
        updatedAt: nowIso
      };
      const entry = {
        transactionId: txId,
        uid: cleanUid,
        type: "withdrawal_paid",
        direction: "none",
        amount: amountCents,
        currency: current.currency,
        balanceBefore: current.availableBalance,
        balanceAfter: current.availableBalance,
        reservedBefore: current.reservedBalance,
        reservedAfter: nextReserved,
        reference,
        idempotencyKey: `withdrawal_paid:${reference}`,
        status: "completed",
        description: `Verified payout completed${params.receiptNumber ? ` \xB7 Receipt ${params.receiptNumber}` : ""}`,
        actor: String(params.actor || "provider:sasapay").slice(0, 80),
        createdAt: nowIso,
        verifiedAt: params.verifiedAt || nowIso,
        ...params.receiptNumber ? { receiptNumber: params.receiptNumber } : {}
      };
      tx.set(acctRef, nextAccount);
      tx.set(db.doc(`walletAccounts/${cleanUid}/ledger/${txId}`), entry);
      tx.update(wLockRef, { state: "paid", paidTxId: txId, paidAt: nowIso });
      return { ok: true, transactionId: txId, account: nextAccount, ledgerEntry: entry };
    });
    if (result.ok && !result.duplicate && result.account) {
      this.scheduleMirror(result.account, result.ledgerEntry);
    }
    return result;
  }
  /**
   * 7. Withdrawal Step C (Failure): Release reserved funds back to availableBalance ONCE.
   *    Strictly refuses to release a withdrawal that has already been confirmed as PAID.
   */
  async releaseFailedWithdrawal(params) {
    const cleanUid = normalizeDocId(params.uid);
    const reference = String(params.reference || "").trim().slice(0, 120);
    if (!cleanUid || !reference) return { ok: false, code: "invalid_reference", error: "UID and reference are required." };
    const db = await this.requireDb();
    if (!db) return this.unavailable();
    const wKey = `withdrawal:${reference}`;
    const wLockRef = db.doc(`walletIdempotency/${hashKey(wKey)}`);
    const acctRef = db.doc(`walletAccounts/${cleanUid}`);
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const result = await db.runTransaction(async (tx) => {
      const [lockSnap, acctSnap] = await Promise.all([tx.get(wLockRef), tx.get(acctRef)]);
      const current = parseAccount(cleanUid, acctSnap.exists ? acctSnap.data() : void 0, nowIso);
      if (!lockSnap.exists) {
        return { ok: false, code: "not_found", error: `No reserved withdrawal found for ${reference}.`, account: current };
      }
      const lock = lockSnap.data();
      if (String(lock.uid || "") !== cleanUid) {
        return { ok: false, code: "unauthorized", error: "Withdrawal belongs to a different user.", account: current };
      }
      const state = String(lock.state || "");
      if (state === "released") {
        return { ok: true, duplicate: true, transactionId: String(lock.releasedTxId || ""), account: current };
      }
      if (state === "paid") {
        return {
          ok: false,
          code: "already_finalized",
          error: "Cannot refund/release a withdrawal that has already been paid.",
          account: current
        };
      }
      const amountCents = Math.max(0, Math.trunc(Number(lock.amountCents) || 0));
      if (current.reservedBalance < amountCents) {
        return { ok: false, code: "conflict", error: "Reserved balance mismatch during release.", account: current };
      }
      const nextAvailable = current.availableBalance + amountCents;
      const nextReserved = current.reservedBalance - amountCents;
      const txId = makeTxId("wdr_rel");
      const nextAccount = {
        ...current,
        availableBalance: nextAvailable,
        reservedBalance: nextReserved,
        accountVersion: current.accountVersion + 1,
        updatedAt: nowIso
      };
      const entry = {
        transactionId: txId,
        uid: cleanUid,
        type: "withdrawal_release",
        direction: "credit",
        amount: amountCents,
        currency: current.currency,
        balanceBefore: current.availableBalance,
        balanceAfter: nextAvailable,
        reservedBefore: current.reservedBalance,
        reservedAfter: nextReserved,
        reference,
        idempotencyKey: `withdrawal_release:${reference}`,
        status: "completed",
        description: String(params.reason || `Failed withdrawal released (${reference})`).slice(0, 180),
        actor: String(params.actor || "system:withdrawal_release").slice(0, 80),
        createdAt: nowIso
      };
      tx.set(acctRef, nextAccount);
      tx.set(db.doc(`walletAccounts/${cleanUid}/ledger/${txId}`), entry);
      tx.update(wLockRef, { state: "released", releasedTxId: txId, releasedAt: nowIso });
      return { ok: true, transactionId: txId, account: nextAccount, ledgerEntry: entry };
    });
    if (result.ok && !result.duplicate && result.account) {
      this.scheduleMirror(result.account, result.ledgerEntry);
    }
    return result;
  }
  /**
   * 8. Admin Auditable Adjustment (requires admin actor + clear reason >= 4 chars).
   */
  async adminAdjustWallet(params) {
    const cleanUid = normalizeDocId(params.uid);
    const reference = String(params.reference || "").trim().slice(0, 120);
    const cleanReason = String(params.reason || "").trim().slice(0, 200);
    const cleanActor = String(params.actor || "").trim().slice(0, 100);
    if (!cleanUid || !reference || !cleanActor) return { ok: false, code: "unauthorized", error: "UID, reference, and admin actor are required." };
    if (cleanReason.length < 4) return { ok: false, code: "reason_required", error: "A clear audit reason (min 4 chars) is required." };
    if (!Number.isSafeInteger(params.deltaCents) || params.deltaCents === 0 || Math.abs(params.deltaCents) > MAX_AMOUNT_CENTS) {
      return { ok: false, code: "invalid_amount", error: "Adjustment amount must be a non-zero integer in cents." };
    }
    const db = await this.requireDb();
    if (!db) return this.unavailable();
    const idemKey = `admin_adj:${reference}`;
    const idemRef = db.doc(`walletIdempotency/${hashKey(idemKey)}`);
    const acctRef = db.doc(`walletAccounts/${cleanUid}`);
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const result = await db.runTransaction(async (tx) => {
      const [idemSnap, acctSnap] = await Promise.all([tx.get(idemRef), tx.get(acctRef)]);
      const current = parseAccount(cleanUid, acctSnap.exists ? acctSnap.data() : void 0, nowIso);
      if (idemSnap.exists) {
        return { ok: true, duplicate: true, transactionId: String(idemSnap.data()?.transactionId || ""), account: current };
      }
      let nextAvailable = current.availableBalance;
      let nextFake = current.fakeBalance;
      if (params.kind === "fake") {
        nextFake = current.fakeBalance + params.deltaCents;
        if (nextFake < 0) {
          return {
            ok: false,
            code: "insufficient_balance",
            error: `Insufficient promo balance (KSh ${centsToMajor(current.fakeBalance).toFixed(2)}).`,
            account: current
          };
        }
      } else {
        nextAvailable = current.availableBalance + params.deltaCents;
        if (nextAvailable < 0) {
          return {
            ok: false,
            code: "insufficient_balance",
            error: `Insufficient real balance (KSh ${centsToMajor(current.availableBalance).toFixed(2)}).`,
            account: current
          };
        }
      }
      const txId = makeTxId("adj");
      const nextAccount = {
        ...current,
        availableBalance: nextAvailable,
        fakeBalance: nextFake,
        accountVersion: current.accountVersion + 1,
        updatedAt: nowIso
      };
      const entry = {
        transactionId: txId,
        uid: cleanUid,
        type: "admin_adjustment",
        direction: params.deltaCents > 0 ? "credit" : "debit",
        amount: Math.abs(params.deltaCents),
        currency: current.currency,
        balanceBefore: current.availableBalance,
        balanceAfter: nextAvailable,
        reservedBefore: current.reservedBalance,
        reservedAfter: current.reservedBalance,
        reference,
        idempotencyKey: idemKey,
        status: "completed",
        description: `[${params.kind.toUpperCase()}] ${cleanReason}`.slice(0, 180),
        actor: cleanActor,
        createdAt: nowIso,
        verifiedAt: nowIso
      };
      tx.set(acctRef, nextAccount);
      tx.set(db.doc(`walletAccounts/${cleanUid}/ledger/${txId}`), entry);
      tx.set(idemRef, { uid: cleanUid, transactionId: txId, reference, type: "admin_adjustment", createdAt: nowIso });
      return { ok: true, transactionId: txId, account: nextAccount, ledgerEntry: entry };
    });
    if (result.ok && !result.duplicate && result.account) {
      this.scheduleMirror(result.account, result.ledgerEntry);
    }
    return result;
  }
  /**
   * 9. Safe One-Time Legacy Balance Migration (PRIMARY database user doc ONLY — NEVER sums secondary mirrors!).
   *    Idempotent via walletMigrations/{uid} marker AND checks walletAccounts/{uid}.accountVersion.
   */
  async migrateLegacyUserOnce(params) {
    const cleanUid = normalizeDocId(params.uid);
    const legacyCents = Math.trunc(Number(params.primaryLegacyBalanceCents) || 0);
    const legacyFakeCents = Math.max(0, Math.trunc(Number(params.primaryLegacyFakeCents) || 0));
    if (!cleanUid || !Number.isSafeInteger(legacyCents) || legacyCents < 0) {
      return {
        uid: cleanUid || String(params.uid || ""),
        status: "failed",
        legacyBalanceCents: 0,
        newAvailableCents: 0,
        reason: "Invalid legacy balance or UID."
      };
    }
    const db = await this.requireDb();
    if (!db) {
      return {
        uid: cleanUid,
        status: "failed",
        legacyBalanceCents: legacyCents,
        newAvailableCents: 0,
        reason: "Primary Firestore database unavailable."
      };
    }
    const migRef = db.doc(`walletMigrations/${cleanUid}`);
    const acctRef = db.doc(`walletAccounts/${cleanUid}`);
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    if (params.dryRun !== false) {
      const [migSnap, acctSnap] = await Promise.all([migRef.get(), acctRef.get()]);
      if (migSnap.exists) {
        const acct = parseAccount(cleanUid, acctSnap.exists ? acctSnap.data() : void 0, nowIso);
        return {
          uid: cleanUid,
          status: "already_migrated",
          legacyBalanceCents: legacyCents,
          newAvailableCents: acct.availableBalance,
          reason: "Migration marker already present \u2014 will never re-import old balance."
        };
      }
      if (acctSnap.exists && Number(acctSnap.data()?.accountVersion || 0) > 0) {
        const acct = parseAccount(cleanUid, acctSnap.data(), nowIso);
        return {
          uid: cleanUid,
          status: "skipped",
          legacyBalanceCents: legacyCents,
          newAvailableCents: acct.availableBalance,
          reason: "Account already has active ledger history (accountVersion > 0) \u2014 old user doc will NOT overwrite it."
        };
      }
      return {
        uid: cleanUid,
        status: "migrated",
        legacyBalanceCents: legacyCents,
        newAvailableCents: legacyCents,
        reason: "DRY-RUN: Eligible for one-time migration from primary users doc."
      };
    }
    return db.runTransaction(async (tx) => {
      const [migSnap, acctSnap] = await Promise.all([tx.get(migRef), tx.get(acctRef)]);
      if (migSnap.exists) {
        const acct = parseAccount(cleanUid, acctSnap.exists ? acctSnap.data() : void 0, nowIso);
        return {
          uid: cleanUid,
          status: "already_migrated",
          legacyBalanceCents: legacyCents,
          newAvailableCents: acct.availableBalance,
          reason: "Migration marker already present."
        };
      }
      if (acctSnap.exists && Number(acctSnap.data()?.accountVersion || 0) > 0) {
        const acct = parseAccount(cleanUid, acctSnap.data(), nowIso);
        tx.set(migRef, {
          uid: cleanUid,
          status: "skipped",
          legacyBalanceCents: legacyCents,
          preservedAvailableCents: acct.availableBalance,
          migratedAt: nowIso
        });
        return {
          uid: cleanUid,
          status: "skipped",
          legacyBalanceCents: legacyCents,
          newAvailableCents: acct.availableBalance,
          reason: "Newer durable wallet exists \u2014 preserved without overwriting."
        };
      }
      const nextAccount = {
        uid: cleanUid,
        currency: VALID_CURRENCY,
        availableBalance: legacyCents,
        reservedBalance: 0,
        fakeBalance: legacyFakeCents,
        totalDeposits: 0,
        totalWithdrawals: 0,
        totalStakes: 0,
        totalWinnings: 0,
        accountVersion: 1,
        migrationStatus: "migrated",
        migrationSource: params.sourceLabel || "primary:users",
        createdAt: nowIso,
        updatedAt: nowIso
      };
      const txId = makeTxId("mig");
      const entry = {
        transactionId: txId,
        uid: cleanUid,
        type: "opening_migration",
        direction: legacyCents > 0 ? "credit" : "none",
        amount: legacyCents,
        currency: VALID_CURRENCY,
        balanceBefore: 0,
        balanceAfter: legacyCents,
        reservedBefore: 0,
        reservedAfter: 0,
        reference: `MIGRATION_${cleanUid}`,
        idempotencyKey: `opening_migration:${cleanUid}`,
        status: "completed",
        description: `One-time migration from ${params.sourceLabel || "primary:users"}`,
        actor: "system:migration",
        createdAt: nowIso,
        verifiedAt: nowIso
      };
      tx.set(acctRef, nextAccount);
      tx.set(db.doc(`walletAccounts/${cleanUid}/ledger/${txId}`), entry);
      tx.set(migRef, {
        uid: cleanUid,
        status: "migrated",
        legacyBalanceCents: legacyCents,
        newAvailableCents: legacyCents,
        transactionId: txId,
        source: params.sourceLabel || "primary:users",
        migratedAt: nowIso
      });
      return {
        uid: cleanUid,
        status: "migrated",
        legacyBalanceCents: legacyCents,
        newAvailableCents: legacyCents,
        reason: "Migrated once atomically."
      };
    });
  }
  async runMigrationBatch(params) {
    const dryRun = params.dryRun !== false;
    const rows = [];
    for (const u of params.legacyUsers) {
      try {
        rows.push(await this.migrateLegacyUserOnce({ ...u, dryRun }));
      } catch (err) {
        rows.push({
          uid: u.uid,
          status: "failed",
          legacyBalanceCents: Math.max(0, Math.trunc(Number(u.primaryLegacyBalanceCents) || 0)),
          newAvailableCents: 0,
          reason: err instanceof Error ? err.message : "Migration error"
        });
      }
    }
    return {
      dryRun,
      generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      totalScanned: rows.length,
      migratedCount: rows.filter((r) => r.status === "migrated").length,
      alreadyMigratedCount: rows.filter((r) => r.status === "already_migrated").length,
      skippedCount: rows.filter((r) => r.status === "skipped").length,
      failedCount: rows.filter((r) => r.status === "failed").length,
      totalMigratedCents: rows.filter((r) => r.status === "migrated").reduce((sum, r) => sum + r.newAvailableCents, 0),
      rows
    };
  }
};

// server.ts
var __filename3 = fileURLToPath3(import.meta.url);
var __dirname3 = path8.dirname(__filename3);
var cache = /* @__PURE__ */ new Map();
function loadFirebaseConfig() {
  try {
    const cfgPath = path8.resolve(__dirname3, "firebase-applet-config.json");
    if (fs8.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs8.readFileSync(cfgPath, "utf8"));
      return {
        projectId: parsed.projectId || process.env.FIREBASE_PROJECT_ID || "",
        firestoreDatabaseId: parsed.firestoreDatabaseId || "",
        apiKey: parsed.apiKey || process.env.FIREBASE_API_KEY || ""
      };
    }
  } catch {
  }
  return {
    projectId: process.env.FIREBASE_PROJECT_ID || "",
    firestoreDatabaseId: "",
    apiKey: process.env.FIREBASE_API_KEY || ""
  };
}
var {
  projectId: FIREBASE_PROJECT_ID,
  firestoreDatabaseId: FIREBASE_DATABASE_ID,
  apiKey: FIREBASE_API_KEY
} = loadFirebaseConfig();
var AUTH_FIREBASE_CONFIG = {
  projectId: FIREBASE_PROJECT_ID,
  firestoreDatabaseId: FIREBASE_DATABASE_ID,
  apiKey: FIREBASE_API_KEY
};
var ALLOWED_FIREBASE_PROJECT_IDS = new Set(
  [FIREBASE_PROJECT_ID].filter(Boolean)
);
initDualFirebaseAdmin({
  projectId: FIREBASE_PROJECT_ID,
  primaryDatabaseId: FIREBASE_DATABASE_ID,
  secondaryProjectId: process.env.FIREBASE_SECONDARY_PROJECT_ID || "",
  secondaryDatabaseId: process.env.FIREBASE_SECONDARY_DATABASE_ID || ""
});
function buildFirestoreRestBaseUrl(projectId, databaseId) {
  if (!projectId) return "";
  const dbId = databaseId || "(default)";
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(dbId)}/documents`;
}
function getFirestoreRestTargets() {
  const targets = [];
  if (AUTH_FIREBASE_CONFIG.projectId && AUTH_FIREBASE_CONFIG.apiKey) {
    targets.push({
      base: buildFirestoreRestBaseUrl(
        AUTH_FIREBASE_CONFIG.projectId,
        AUTH_FIREBASE_CONFIG.firestoreDatabaseId
      ),
      apiKey: AUTH_FIREBASE_CONFIG.apiKey
    });
  }
  if (FIREBASE_PROJECT_ID && FIREBASE_API_KEY && (FIREBASE_PROJECT_ID !== AUTH_FIREBASE_CONFIG.projectId || FIREBASE_DATABASE_ID !== AUTH_FIREBASE_CONFIG.firestoreDatabaseId)) {
    targets.push({
      base: buildFirestoreRestBaseUrl(FIREBASE_PROJECT_ID, FIREBASE_DATABASE_ID),
      apiKey: FIREBASE_API_KEY
    });
  }
  return targets;
}
function fromFirestoreRestValue(val) {
  if (!val || typeof val !== "object") return void 0;
  const v = val;
  if ("stringValue" in v) return String(v.stringValue ?? "");
  if ("booleanValue" in v) return Boolean(v.booleanValue);
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return Number(v.doubleValue);
  if ("timestampValue" in v) return String(v.timestampValue ?? "");
  if ("nullValue" in v) return null;
  if ("arrayValue" in v) {
    const arr = v.arrayValue?.values;
    return Array.isArray(arr) ? arr.map((item) => fromFirestoreRestValue(item)) : [];
  }
  if ("mapValue" in v) {
    const fields = v.mapValue?.fields;
    if (!fields || typeof fields !== "object") return {};
    const out = {};
    for (const [k, fv] of Object.entries(fields)) {
      out[k] = fromFirestoreRestValue(fv);
    }
    return out;
  }
  return void 0;
}
function decodeFirestoreRestDocument(doc) {
  if (!doc || typeof doc !== "object") return null;
  const fields = doc.fields;
  if (!fields || typeof fields !== "object") return null;
  const out = {};
  for (const [k, fv] of Object.entries(fields)) {
    out[k] = fromFirestoreRestValue(fv);
  }
  return out;
}
async function fetchFirestorePublicDoc(docPath) {
  const targets = getFirestoreRestTargets();
  if (targets.length === 0) return null;
  const cleanPath = docPath.replace(/^\/+/, "");
  for (const target of targets) {
    try {
      const url = `${target.base}/${cleanPath}?key=${encodeURIComponent(target.apiKey)}`;
      const res = await fetch(url, {
        cache: "no-store",
        headers: {
          Accept: "application/json",
          "Cache-Control": "no-cache, no-store",
          Pragma: "no-cache"
        },
        signal: AbortSignal.timeout(4500)
      });
      if (!res.ok) continue;
      const json = await res.json();
      const decoded = decodeFirestoreRestDocument(json);
      if (decoded) return decoded;
    } catch {
    }
  }
  return null;
}
async function runFirestoreActiveQuery(collectionId, limitCount = 100) {
  const targets = getFirestoreRestTargets();
  if (targets.length === 0) return null;
  for (const target of targets) {
    try {
      const url = `${target.base}:runQuery?key=${encodeURIComponent(target.apiKey)}`;
      const res = await fetch(url, {
        method: "POST",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "Cache-Control": "no-cache, no-store",
          Pragma: "no-cache"
        },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId }],
            where: {
              fieldFilter: {
                field: { fieldPath: "active" },
                op: "EQUAL",
                value: { booleanValue: true }
              }
            },
            limit: limitCount
          }
        }),
        signal: AbortSignal.timeout(4500)
      });
      if (!res.ok) continue;
      const rows = await res.json();
      if (!Array.isArray(rows)) continue;
      const docs = [];
      for (const row of rows) {
        const decoded = decodeFirestoreRestDocument(row?.document);
        if (decoded) docs.push(decoded);
      }
      if (docs.length > 0) return docs;
    } catch {
    }
  }
  return null;
}
var googleCertsCache = null;
async function getGooglePublicCerts() {
  if (googleCertsCache && googleCertsCache.expiresAt > Date.now()) {
    return googleCertsCache.certs;
  }
  const res = await fetch(
    "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com",
    { signal: AbortSignal.timeout(5e3) }
  );
  if (!res.ok) {
    throw new Error("Failed to fetch Firebase signing certificates");
  }
  const certs = await res.json();
  const cc = res.headers.get("cache-control") || "";
  const maxAgeMatch = cc.match(/max-age=(\d+)/);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1e3 : 36e5;
  googleCertsCache = { certs, expiresAt: Date.now() + ttlMs };
  return certs;
}
function decodeBase64Url(input) {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = normalized.length % 4 === 0 ? "" : "=".repeat(4 - normalized.length % 4);
  return Buffer.from(normalized + pad, "base64");
}
async function verifyFirebaseIdToken(token) {
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("Invalid token structure");
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(decodeBase64Url(headerB64).toString("utf8"));
  const payload = JSON.parse(decodeBase64Url(payloadB64).toString("utf8"));
  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("Unsupported token algorithm");
  }
  const tokenAud = String(payload.aud || "");
  if (!tokenAud || !ALLOWED_FIREBASE_PROJECT_IDS.has(tokenAud)) {
    throw new Error("Invalid token audience");
  }
  if (payload.iss !== `https://securetoken.google.com/${tokenAud}`) {
    throw new Error("Invalid token issuer");
  }
  if (!payload.sub || typeof payload.exp !== "number" || payload.exp * 1e3 <= Date.now()) {
    throw new Error("Token expired or missing subject");
  }
  let certs = await getGooglePublicCerts();
  let certPem = certs[header.kid];
  if (!certPem) {
    googleCertsCache = null;
    certs = await getGooglePublicCerts();
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw new Error("Unknown signing key");
  }
  const verifier = crypto7.createVerify("RSA-SHA256");
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const sigBuf = decodeBase64Url(sigB64);
  if (!verifier.verify(certPem, sigBuf)) {
    throw new Error("Invalid token signature");
  }
  return {
    uid: payload.sub,
    email: payload.email,
    emailVerified: Boolean(payload.email_verified),
    phoneNumber: payload.phone_number,
    name: payload.name,
    signInProvider: payload.firebase?.sign_in_provider
  };
}
var DEFAULT_ADMIN_EMAILS = ["omondiamimo234@gmail.com", "amivoncompanyltd@gmail.com", "amishnetke@gmail.com"];
var ENV_ADMIN_EMAILS = (process.env.ADMIN_EMAILS || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
var ADMIN_EMAILS = Array.from(/* @__PURE__ */ new Set([...DEFAULT_ADMIN_EMAILS, ...ENV_ADMIN_EMAILS]));
function isServerAdminEmail(email) {
  return Boolean(email && ADMIN_EMAILS.includes(email.toLowerCase()));
}
async function requireFirebaseAuth(req, res, next) {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    res.status(401).json({ ok: false, error: "Sign in required." });
    return;
  }
  const token = authHeader.slice(7).trim();
  try {
    const user = await verifyFirebaseIdToken(token);
    req.authUser = user;
    next();
  } catch {
    res.status(401).json({ ok: false, error: "Session verification failed. Please sign in again." });
  }
}
function requireAdminAuth(req, res, next) {
  const authUser = req.authUser;
  if (!isServerAdminEmail(authUser?.email) || !authUser?.emailVerified && authUser?.signInProvider !== "google.com") {
    res.status(403).json({ ok: false, error: "Administrator authentication required." });
    return;
  }
  next();
}
var DATA_DIR2 = path8.resolve(__dirname3, ".data");
var API_INTEGRATIONS_FILE = path8.join(DATA_DIR2, "api_integrations.json");
var DEPOSIT_ACCOUNTS_FILE = path8.join(DATA_DIR2, "deposit_accounts.json");
var MANUAL_DEPOSITS_FILE = path8.join(DATA_DIR2, "manual_deposits.json");
function isDisallowedInternalHost(hostname) {
  const h = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!h) return true;
  if (h === "localhost" || h === "0.0.0.0" || h === "::" || h === "::1" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal") || h === "metadata.google.internal") {
    return true;
  }
  if (/^127\./.test(h) || /^10\./.test(h) || /^169\.254\./.test(h) || /^192\.168\./.test(h)) {
    return true;
  }
  const m172 = h.match(/^172\.(\d{1,3})\./);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) {
    return true;
  }
  const mCgnat = h.match(/^100\.(\d{1,3})\./);
  if (mCgnat && Number(mCgnat[1]) >= 64 && Number(mCgnat[1]) <= 127) {
    return true;
  }
  if (/^(fe80|fc00|fd[0-9a-f]{2}|::ffff:127\.|::ffff:10\.|::ffff:192\.168\.|::ffff:169\.254\.)/i.test(h)) {
    return true;
  }
  return false;
}
function sanitizeExternalApiBaseUrl(raw, fallbackUrl) {
  const val = String(raw || "").trim().slice(0, 300);
  if (!val) return fallbackUrl;
  try {
    const parsed = new URL(val);
    if (parsed.protocol !== "https:") return fallbackUrl;
    if (parsed.username || parsed.password) return fallbackUrl;
    if (isDisallowedInternalHost(parsed.hostname)) return fallbackUrl;
    return parsed.toString().replace(/\/+$/, "");
  } catch {
    return fallbackUrl;
  }
}
function validateUserProvidedApiBaseUrl(raw) {
  const trimmed = raw.trim().slice(0, 300);
  if (!trimmed) return { ok: true, url: "" };
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "Base URL must be a valid HTTPS URL (e.g. https://api.example.com)." };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, error: "API Base URL must use HTTPS." };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: "API Base URL must not contain embedded credentials." };
  }
  if (isDisallowedInternalHost(parsed.hostname)) {
    return { ok: false, error: "API Base URL cannot target private or local network addresses." };
  }
  return { ok: true, url: parsed.toString().replace(/\/+$/, "") };
}
function sanitizeApiPath(raw, fallbackPath) {
  const trimmed = String(raw || "").trim().slice(0, 180);
  if (!trimmed) return fallbackPath;
  const withSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  if (withSlash.startsWith("//") || withSlash.includes("..") || /[\s\r\n<>]/.test(withSlash)) {
    return fallbackPath;
  }
  if (!/^\/[a-zA-Z0-9/_?&=.{}-]+$/.test(withSlash)) {
    return fallbackPath;
  }
  return withSlash;
}
function sanitizeHeaderName(raw, fallbackHeader) {
  const trimmed = String(raw || "").trim().slice(0, 64);
  if (!trimmed) return fallbackHeader;
  return /^[a-zA-Z0-9-]{2,64}$/.test(trimmed) ? trimmed : fallbackHeader;
}
function getPublicAppOrigin(req) {
  const envUrl = String(process.env.APP_URL || "").trim().replace(/\/+$/, "");
  if (envUrl && !envUrl.includes("MY_APP_URL") && (envUrl.startsWith("https://") || envUrl.startsWith("http://"))) {
    return envUrl;
  }
  if (req) {
    const proto = String(req.headers["x-forwarded-proto"] || req.protocol || "https").split(",")[0].trim();
    const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
    if (host && !host.startsWith("localhost") && !host.startsWith("127.0.0.1")) {
      return `${proto === "http" ? "http" : "https"}://${host}`;
    }
  }
  return "https://swaribet.shop";
}
function sanitizeGatewayCredential(raw) {
  return String(raw || "").trim().replace(/^["'`]+|["'`]+$/g, "").replace(/[\r\n\t]+/g, "").trim();
}
function resolveGatewayCallbackUrl(configuredUrl, apiPath, req) {
  const raw = String(configuredUrl || "").trim();
  if (raw && (raw.startsWith("https://") || raw.startsWith("http://"))) {
    return raw;
  }
  return `${getPublicAppOrigin(req)}${apiPath}`;
}
function normalizeGatewayPath(rawPath, fallback) {
  const cleaned = String(rawPath || fallback).trim().replace(/^\/+/, "");
  return `/${cleaned}`;
}
function parsePaymentAmount(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : NaN;
  if (typeof value === "string") {
    const cleaned = value.replace(/[,\sKESksh]/gi, "").trim();
    if (!cleaned) return NaN;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : NaN;
  }
  return NaN;
}
function defaultGatewayFor(provider) {
  switch (provider) {
    case "sasapay":
      return {
        provider: "sasapay",
        label: "SasaPay",
        enabled: false,
        allowDeposit: true,
        allowWithdraw: true,
        environment: "sandbox",
        baseUrl: "https://sandbox.sasapay.app/api/v1",
        apiKey: "",
        secretKey: "",
        webhookSecret: "",
        merchantCode: "",
        paybillCode: "",
        tillCode: "",
        defaultMerchantType: "paybill",
        callbackUrl: `${getPublicAppOrigin()}/api/sasapay/callback`,
        ipnUrl: `${getPublicAppOrigin()}/api/sasapay/ipn`,
        shortcode: "",
        passkey: "",
        initiatorName: "",
        securityCredential: "",
        depositPath: "/payments/request-payment/",
        withdrawPath: "/payments/b2c/",
        quotePath: ""
      };
    case "astropay":
      return {
        provider: "astropay",
        label: "AstroPay",
        enabled: false,
        allowDeposit: true,
        allowWithdraw: true,
        environment: "sandbox",
        baseUrl: "https://onetouch-api-sandbox.astropay.com",
        apiKey: "",
        secretKey: "",
        webhookSecret: "",
        merchantCode: "",
        callbackUrl: `${getPublicAppOrigin()}/api/astropay/callback`,
        ipnUrl: `${getPublicAppOrigin()}/api/astropay/callback`,
        shortcode: "",
        passkey: "",
        initiatorName: "",
        securityCredential: "",
        depositPath: "/merchant/v1/deposit/init",
        withdrawPath: "/merchant/v2/cashout/init",
        quotePath: ""
      };
    case "daraja":
      return {
        provider: "daraja",
        label: "M-Pesa Daraja",
        enabled: false,
        allowDeposit: true,
        allowWithdraw: true,
        environment: "sandbox",
        baseUrl: "https://sandbox.safaricom.co.ke",
        apiKey: "",
        secretKey: "",
        webhookSecret: "",
        merchantCode: "",
        callbackUrl: `${getPublicAppOrigin()}/api/daraja/callback`,
        ipnUrl: `${getPublicAppOrigin()}/api/daraja/callback`,
        shortcode: "",
        passkey: "",
        initiatorName: "",
        securityCredential: "",
        depositPath: "/mpesa/stkpush/v1/processrequest",
        withdrawPath: "/mpesa/b2c/v3/paymentrequest",
        quotePath: ""
      };
    case "paystack":
      return {
        provider: "paystack",
        label: "Paystack",
        enabled: false,
        allowDeposit: true,
        allowWithdraw: true,
        environment: "sandbox",
        baseUrl: "https://api.paystack.co",
        apiKey: "",
        secretKey: "",
        webhookSecret: "",
        merchantCode: "",
        callbackUrl: `${getPublicAppOrigin()}/api/paystack/callback`,
        ipnUrl: `${getPublicAppOrigin()}/api/paystack/webhook`,
        shortcode: "",
        passkey: "",
        initiatorName: "",
        securityCredential: "",
        depositPath: "/charge",
        withdrawPath: "/transfer",
        quotePath: "/balance"
      };
    case "custom":
    default:
      return {
        provider: "custom",
        label: "Custom Gateway",
        enabled: false,
        allowDeposit: true,
        allowWithdraw: true,
        environment: "production",
        baseUrl: "https://api.example.com/v1",
        apiKey: "",
        secretKey: "",
        webhookSecret: "",
        merchantCode: "",
        callbackUrl: `${getPublicAppOrigin()}/api/custom/callback`,
        ipnUrl: `${getPublicAppOrigin()}/api/custom/callback`,
        shortcode: "",
        passkey: "",
        initiatorName: "",
        securityCredential: "",
        depositPath: "/charges",
        withdrawPath: "/disbursements",
        quotePath: "/disbursements/quote"
      };
  }
}
function defaultAdminIntegrations() {
  return {
    payment: {
      primaryProvider: "sasapay",
      gateways: {
        sasapay: defaultGatewayFor("sasapay"),
        astropay: defaultGatewayFor("astropay"),
        paystack: defaultGatewayFor("paystack"),
        daraja: defaultGatewayFor("daraja"),
        custom: defaultGatewayFor("custom")
      }
    },
    sports: {
      provider: "sportscore",
      baseUrl: sanitizeExternalApiBaseUrl(process.env.SPORTS_API_BASE_URL, ""),
      apiKey: "",
      apiKeyHeader: "X-Api-Key",
      liveEndpoint: "/api/v1/{sport}/live",
      fixturesEndpoint: "/api/v1/fixtures?sport={sport}&date={date}&limit=500"
    },
    updatedAtIso: ""
  };
}
function sanitizeGatewayConfig(provider, raw, existing) {
  const def = existing || defaultGatewayFor(provider);
  const env = raw?.environment === "production" ? "production" : raw?.environment === "sandbox" ? "sandbox" : def.environment;
  let candidateBase = raw?.baseUrl !== void 0 ? String(raw.baseUrl || "").trim() : def.baseUrl;
  if (provider === "sasapay" && (!candidateBase || candidateBase.includes("sasapay.app"))) {
    candidateBase = env === "production" ? "https://api.sasapay.app/api/v1" : "https://sandbox.sasapay.app/api/v1";
  } else if (provider === "astropay" && (!candidateBase || candidateBase.includes("astropay.com"))) {
    candidateBase = resolveAstroPayBaseUrl(void 0, env);
  } else if (provider === "daraja" && (!candidateBase || candidateBase.includes("safaricom.co.ke"))) {
    candidateBase = env === "production" ? "https://api.safaricom.co.ke" : "https://sandbox.safaricom.co.ke";
  }
  const paybillCode = raw?.paybillCode !== void 0 ? String(raw.paybillCode || "").trim().slice(0, 40) : def.paybillCode || "";
  const tillCode = raw?.tillCode !== void 0 ? String(raw.tillCode || "").trim().slice(0, 40) : def.tillCode || "";
  const defaultMerchantType = raw?.defaultMerchantType === "till" ? "till" : raw?.defaultMerchantType === "paybill" ? "paybill" : def.defaultMerchantType === "till" ? "till" : "paybill";
  const rawMerchant = raw?.merchantCode !== void 0 ? String(raw.merchantCode || "").trim().slice(0, 80) : def.merchantCode;
  const resolvedMerchantCode = provider === "sasapay" ? (defaultMerchantType === "till" ? tillCode || paybillCode : paybillCode || tillCode) || rawMerchant : rawMerchant;
  return {
    provider,
    label: String(raw?.label || def.label).trim().slice(0, 40) || def.label,
    enabled: raw?.enabled !== void 0 ? Boolean(raw.enabled) : def.enabled,
    allowDeposit: raw?.allowDeposit !== void 0 ? Boolean(raw.allowDeposit) : def.allowDeposit,
    allowWithdraw: raw?.allowWithdraw !== void 0 ? Boolean(raw.allowWithdraw) : def.allowWithdraw,
    environment: env,
    baseUrl: sanitizeExternalApiBaseUrl(candidateBase, def.baseUrl),
    apiKey: raw?.apiKey !== void 0 ? String(raw.apiKey || "").trim().slice(0, 500) : def.apiKey,
    secretKey: raw?.secretKey !== void 0 ? String(raw.secretKey || "").trim().slice(0, 500) : def.secretKey,
    webhookSecret: raw?.webhookSecret !== void 0 ? String(raw.webhookSecret || "").trim().slice(0, 500) : def.webhookSecret,
    merchantCode: resolvedMerchantCode,
    ...provider === "sasapay" ? {
      paybillCode,
      tillCode,
      defaultMerchantType
    } : {},
    callbackUrl: sanitizeExternalApiBaseUrl(raw?.callbackUrl !== void 0 ? raw.callbackUrl : def.callbackUrl, def.callbackUrl),
    ipnUrl: sanitizeExternalApiBaseUrl(raw?.ipnUrl !== void 0 ? raw.ipnUrl : def.ipnUrl, def.ipnUrl),
    shortcode: raw?.shortcode !== void 0 ? String(raw.shortcode || "").trim().slice(0, 80) : def.shortcode,
    passkey: raw?.passkey !== void 0 ? String(raw.passkey || "").trim().slice(0, 500) : def.passkey,
    initiatorName: raw?.initiatorName !== void 0 ? String(raw.initiatorName || "").trim().slice(0, 120) : def.initiatorName,
    securityCredential: raw?.securityCredential !== void 0 ? String(raw.securityCredential || "").trim().slice(0, 800) : def.securityCredential,
    depositPath: sanitizeApiPath(raw?.depositPath, def.depositPath),
    withdrawPath: sanitizeApiPath(raw?.withdrawPath, def.withdrawPath),
    quotePath: raw?.quotePath !== void 0 && String(raw.quotePath).trim() === "" ? "" : sanitizeApiPath(raw?.quotePath, def.quotePath)
  };
}
var adminIntegrationsStore = defaultAdminIntegrations();
try {
  if (fs8.existsSync(API_INTEGRATIONS_FILE)) {
    const parsed = JSON.parse(
      fs8.readFileSync(API_INTEGRATIONS_FILE, "utf8")
    );
    const defs = defaultAdminIntegrations();
    if (parsed && typeof parsed === "object") {
      const rawPayment = parsed.payment || {};
      const rawGateways = rawPayment.gateways || {};
      if (rawPayment.gateways && typeof rawPayment.gateways === "object") {
        const primaryRaw = String(rawPayment.primaryProvider || "sasapay").toLowerCase();
        const primaryProvider = primaryRaw === "astropay" || primaryRaw === "paystack" || primaryRaw === "daraja" || primaryRaw === "custom" ? primaryRaw : "sasapay";
        adminIntegrationsStore = {
          payment: {
            primaryProvider,
            gateways: {
              sasapay: sanitizeGatewayConfig("sasapay", rawGateways.sasapay),
              astropay: sanitizeGatewayConfig("astropay", rawGateways.astropay),
              paystack: sanitizeGatewayConfig("paystack", rawGateways.paystack),
              daraja: sanitizeGatewayConfig("daraja", rawGateways.daraja),
              custom: sanitizeGatewayConfig("custom", rawGateways.custom)
            }
          },
          sports: {
            provider: parsed.sports?.provider === "custom" ? "custom" : "sportscore",
            baseUrl: sanitizeExternalApiBaseUrl(parsed.sports?.baseUrl, defs.sports.baseUrl),
            apiKey: String(parsed.sports?.apiKey || "").trim().slice(0, 500),
            apiKeyHeader: sanitizeHeaderName(parsed.sports?.apiKeyHeader, "X-Api-Key"),
            liveEndpoint: sanitizeApiPath(parsed.sports?.liveEndpoint, "/api/v1/{sport}/live"),
            fixturesEndpoint: sanitizeApiPath(
              parsed.sports?.fixturesEndpoint,
              "/api/v1/fixtures?sport={sport}&date={date}&limit=500"
            )
          },
          updatedAtIso: String(parsed.updatedAtIso || "")
        };
      } else {
        const legacyProviderRaw = String(rawPayment.provider || "").toLowerCase();
        const mappedProvider = legacyProviderRaw === "sasapay" || legacyProviderRaw === "astropay" || legacyProviderRaw === "paystack" || legacyProviderRaw === "daraja" || legacyProviderRaw === "custom" ? legacyProviderRaw : null;
        if (mappedProvider) {
          defs.payment.primaryProvider = mappedProvider;
          defs.payment.gateways[mappedProvider] = sanitizeGatewayConfig(
            mappedProvider,
            rawPayment
          );
        }
        adminIntegrationsStore = {
          payment: defs.payment,
          sports: {
            provider: parsed.sports?.provider === "custom" ? "custom" : "sportscore",
            baseUrl: sanitizeExternalApiBaseUrl(parsed.sports?.baseUrl, defs.sports.baseUrl),
            apiKey: String(parsed.sports?.apiKey || "").trim().slice(0, 500),
            apiKeyHeader: sanitizeHeaderName(parsed.sports?.apiKeyHeader, "X-Api-Key"),
            liveEndpoint: sanitizeApiPath(parsed.sports?.liveEndpoint, "/api/v1/{sport}/live"),
            fixturesEndpoint: sanitizeApiPath(
              parsed.sports?.fixturesEndpoint,
              "/api/v1/fixtures?sport={sport}&date={date}&limit=500"
            )
          },
          updatedAtIso: String(parsed.updatedAtIso || "")
        };
      }
    }
  }
} catch {
  adminIntegrationsStore = defaultAdminIntegrations();
}
function persistAdminIntegrationsSync() {
  adminIntegrationsStore.updatedAtIso = (/* @__PURE__ */ new Date()).toISOString();
  try {
    if (!fs8.existsSync(DATA_DIR2)) fs8.mkdirSync(DATA_DIR2, { recursive: true });
    fs8.writeFileSync(
      API_INTEGRATIONS_FILE,
      JSON.stringify(adminIntegrationsStore, null, 2),
      { mode: 384 }
    );
  } catch {
  }
  void mirrorAdminDocSet(
    "adminIntegrations",
    "config",
    adminIntegrationsStore
  ).catch(() => {
  });
}
var PAYMENT_LEDGER_FILE = path8.join(DATA_DIR2, "payment_ledger.json");
var PAYMENT_CALLBACK_LOGS_FILE = path8.join(DATA_DIR2, "payment_callbacks.json");
var paymentLedger = /* @__PURE__ */ new Map();
var sasaPayStore = createSasaPaySettingsStore(DATA_DIR2);
function recordFinancialAudit(entry) {
  const row = sasaPayStore.appendAuditLog(entry);
  void mirrorAdminDocSet("auditLogs", row.id, row).catch(() => {
  });
  return row;
}
var onPaymentEntryFinalized = null;
var onPaymentEntryStatusSeen = null;
var paymentCallbackLogs = [];
try {
  if (fs8.existsSync(PAYMENT_CALLBACK_LOGS_FILE)) {
    const parsedLogs = JSON.parse(
      fs8.readFileSync(PAYMENT_CALLBACK_LOGS_FILE, "utf8")
    );
    if (Array.isArray(parsedLogs)) {
      paymentCallbackLogs.push(...parsedLogs.slice(0, 200));
    }
  }
} catch {
}
function recordPaymentCallbackLog(entry) {
  const logItem = {
    id: `cb_${Date.now()}_${crypto7.randomBytes(3).toString("hex")}`,
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
    ...entry,
    reference: String(entry.reference || "").slice(0, 80),
    sourceIp: String(entry.sourceIp || "").slice(0, 64),
    note: String(entry.note || "").slice(0, 200)
  };
  paymentCallbackLogs.unshift(logItem);
  if (paymentCallbackLogs.length > 200) paymentCallbackLogs.length = 200;
  try {
    if (!fs8.existsSync(DATA_DIR2)) fs8.mkdirSync(DATA_DIR2, { recursive: true });
    fs8.writeFileSync(PAYMENT_CALLBACK_LOGS_FILE, JSON.stringify(paymentCallbackLogs, null, 2));
  } catch {
  }
}
var usedProviderReceipts = /* @__PURE__ */ new Map();
var inFlightDepositCredits = /* @__PURE__ */ new Set();
var inFlightVerificationRefs = /* @__PURE__ */ new Set();
try {
  if (fs8.existsSync(PAYMENT_LEDGER_FILE)) {
    const parsed = JSON.parse(fs8.readFileSync(PAYMENT_LEDGER_FILE, "utf8"));
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (item?.reference) {
          paymentLedger.set(item.reference, item);
          if (item.providerRef) paymentLedger.set(item.providerRef, item);
          if (item.merchantTransactionRef) paymentLedger.set(item.merchantTransactionRef, item);
          if (Array.isArray(item.providerAliases)) {
            for (const al of item.providerAliases) {
              if (al) paymentLedger.set(al, item);
            }
          }
          if (item.receiptNumber) {
            paymentLedger.set(item.receiptNumber, item);
            if (item.type === "deposit" && item.status === "completed") {
              usedProviderReceipts.set(item.receiptNumber, item.reference);
            }
          }
        }
      }
    }
  }
} catch {
}
function persistPaymentLedgerSync() {
  try {
    if (!fs8.existsSync(DATA_DIR2)) fs8.mkdirSync(DATA_DIR2, { recursive: true });
    const unique = /* @__PURE__ */ new Map();
    for (const entry of paymentLedger.values()) {
      if (entry?.reference) unique.set(entry.reference, entry);
    }
    const list = Array.from(unique.values()).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 600);
    fs8.writeFileSync(PAYMENT_LEDGER_FILE, JSON.stringify(list, null, 2));
  } catch {
  }
}
function savePaymentLedgerEntry(entry, ...aliases) {
  paymentLedger.set(entry.reference, entry);
  if (entry.providerRef) paymentLedger.set(entry.providerRef, entry);
  if (entry.merchantTransactionRef) paymentLedger.set(entry.merchantTransactionRef, entry);
  const aliasSet = new Set(Array.isArray(entry.providerAliases) ? entry.providerAliases : []);
  for (const a of aliases) {
    if (Array.isArray(a)) {
      for (const item of a) {
        if (item) {
          paymentLedger.set(item, entry);
          aliasSet.add(item);
        }
      }
    } else if (a) {
      paymentLedger.set(a, entry);
      aliasSet.add(a);
    }
  }
  if (entry.receiptNumber) {
    paymentLedger.set(entry.receiptNumber, entry);
  }
  entry.providerAliases = Array.from(aliasSet);
  if (entry.type === "deposit" && (entry.status === "pending" || entry.status === "failed")) {
    onPaymentEntryStatusSeen?.(entry);
  }
  if (entry.status === "completed" && entry.type === "deposit") {
    if (entry.receiptNumber && !usedProviderReceipts.has(entry.receiptNumber)) {
      usedProviderReceipts.set(entry.receiptNumber, entry.reference);
    }
    if (!entry.creditedOnServer || entry.appliedToFirestore === false || entry.walletCreditStatus === "failed") {
      entry.appliedToFirestore = entry.appliedToFirestore === true;
      onPaymentEntryFinalized?.(entry);
    }
  }
  persistPaymentLedgerSync();
}
function finalizePaymentLedgerEntry(entry) {
  savePaymentLedgerEntry(entry);
}
function prunePaymentLedger() {
  if (paymentLedger.size <= 700) return;
  const cutoff = Date.now() - 48 * 36e5;
  for (const [k, v] of paymentLedger.entries()) {
    if (v.updatedAt < cutoff && v.appliedToFirestore !== false) {
      paymentLedger.delete(k);
    }
  }
}
var SERVER_COUNTRY_PAYMENT_META = {
  KE: { currency: "KES", dialPrefix: "254", collectionNetwork: "mpesa_ke", payoutNetwork: "mpesa" },
  UG: { currency: "UGX", dialPrefix: "256", collectionNetwork: "mtn_ug", payoutNetwork: "mtn" },
  TZ: { currency: "TZS", dialPrefix: "255", collectionNetwork: "mpesa_tz", payoutNetwork: "mpesa_tz" },
  RW: { currency: "RWF", dialPrefix: "250", collectionNetwork: "mtn_rw", payoutNetwork: "mtn_rw" },
  GH: { currency: "GHS", dialPrefix: "233", collectionNetwork: "mtn_gh", payoutNetwork: "mtn_gh" },
  NG: { currency: "NGN", dialPrefix: "234", collectionNetwork: "bank_ng", payoutNetwork: "bank_ng" },
  ZA: { currency: "ZAR", dialPrefix: "27", collectionNetwork: "bank_za", payoutNetwork: "bank_za" },
  ZM: { currency: "ZMW", dialPrefix: "260", collectionNetwork: "mtn_zm", payoutNetwork: "mtn_zm" },
  MW: { currency: "MWK", dialPrefix: "265", collectionNetwork: "airtel_mw", payoutNetwork: "airtel_mw" },
  CD: { currency: "CDF", dialPrefix: "243", collectionNetwork: "mpesa_cd", payoutNetwork: "mpesa_cd" },
  ET: { currency: "ETB", dialPrefix: "251", collectionNetwork: "telebirr_et", payoutNetwork: "telebirr_et" },
  CM: { currency: "XAF", dialPrefix: "237", collectionNetwork: "mtn_cm", payoutNetwork: "mtn_cm" },
  CI: { currency: "XOF", dialPrefix: "225", collectionNetwork: "mtn_ci", payoutNetwork: "mtn_ci" },
  SN: { currency: "XOF", dialPrefix: "221", collectionNetwork: "wave_sn", payoutNetwork: "wave_sn" },
  BW: { currency: "BWP", dialPrefix: "267", collectionNetwork: "orange_bw", payoutNetwork: "orange_bw" },
  ZW: { currency: "USD", dialPrefix: "263", collectionNetwork: "ecocash_zw", payoutNetwork: "ecocash_zw" },
  GB: { currency: "GBP", dialPrefix: "44", collectionNetwork: "bank_gb", payoutNetwork: "bank_gb" },
  US: { currency: "USD", dialPrefix: "1", collectionNetwork: "bank_us", payoutNetwork: "bank_us" },
  IN: { currency: "INR", dialPrefix: "91", collectionNetwork: "upi_in", payoutNetwork: "upi_in" },
  AE: { currency: "AED", dialPrefix: "971", collectionNetwork: "bank_ae", payoutNetwork: "bank_ae" },
  DE: { currency: "EUR", dialPrefix: "49", collectionNetwork: "sepa_eu", payoutNetwork: "sepa_eu" },
  FR: { currency: "EUR", dialPrefix: "33", collectionNetwork: "sepa_eu", payoutNetwork: "sepa_eu" },
  GLOBAL: { currency: "USD", dialPrefix: "", collectionNetwork: "mobile_money", payoutNetwork: "mobile_money" }
};
function normalizeKenyanLocalPhone(raw) {
  const clean = raw.replace(/[\s\-()]/g, "").trim();
  if (/^\+?2540(7|1)\d{8}$/.test(clean)) {
    const digits = clean.replace(/^\+?2540/, "");
    return `0${digits}`;
  }
  if (/^\+?254(7|1)\d{8}$/.test(clean)) {
    const digits = clean.startsWith("+") ? clean.slice(1) : clean;
    return `0${digits.slice(3)}`;
  }
  if (/^(7|1)\d{8}$/.test(clean)) {
    return `0${clean}`;
  }
  if (/^0(7|1)\d{8}$/.test(clean)) {
    return clean;
  }
  return null;
}
function normalizeInternationalPhone(raw, requestedCountry, requestedCurrency) {
  const clean = raw.replace(/[\s\-()]/g, "").trim();
  if (!clean) return null;
  const localKe = normalizeKenyanLocalPhone(clean);
  if (localKe) {
    const digits = `254${localKe.slice(1)}`;
    return {
      e164: `+${digits}`,
      digits,
      displayPhone: localKe,
      localKe,
      countryCode: "KE",
      currency: requestedCurrency && /^[A-Z]{3}$/.test(requestedCurrency.toUpperCase()) ? requestedCurrency.toUpperCase() : "KES",
      collectionNetwork: "mpesa_ke",
      payoutNetwork: "mpesa"
    };
  }
  let digitsCandidate = clean.startsWith("00") ? clean.slice(2) : clean;
  digitsCandidate = digitsCandidate.replace(/^\+/, "").replace(/\D/g, "");
  const upperCountry = String(requestedCountry || "").trim().toUpperCase();
  const meta = SERVER_COUNTRY_PAYMENT_META[upperCountry];
  if (clean.startsWith("0") && meta && meta.dialPrefix) {
    const stripped = clean.replace(/^0+/, "").replace(/\D/g, "");
    if (stripped.length >= 6) {
      digitsCandidate = `${meta.dialPrefix}${stripped}`;
    }
  } else if (!clean.startsWith("+") && meta && meta.dialPrefix && digitsCandidate.length >= 6 && digitsCandidate.length <= 10 && !digitsCandidate.startsWith(meta.dialPrefix)) {
    digitsCandidate = `${meta.dialPrefix}${digitsCandidate}`;
  }
  if (!/^[1-9]\d{6,14}$/.test(digitsCandidate)) {
    return null;
  }
  let inferredCountry = upperCountry && SERVER_COUNTRY_PAYMENT_META[upperCountry] ? upperCountry : "";
  if (!inferredCountry) {
    const matched = Object.entries(SERVER_COUNTRY_PAYMENT_META).filter(([, m]) => m.dialPrefix).sort((a, b) => b[1].dialPrefix.length - a[1].dialPrefix.length).find(([, m]) => digitsCandidate.startsWith(m.dialPrefix));
    inferredCountry = matched ? matched[0] : "GLOBAL";
  }
  const resolvedMeta = SERVER_COUNTRY_PAYMENT_META[inferredCountry] || SERVER_COUNTRY_PAYMENT_META.GLOBAL;
  const currency = requestedCurrency && /^[A-Z]{3}$/.test(requestedCurrency.toUpperCase()) ? requestedCurrency.toUpperCase() : resolvedMeta.currency;
  return {
    e164: `+${digitsCandidate}`,
    digits: digitsCandidate,
    displayPhone: `+${digitsCandidate}`,
    localKe: null,
    countryCode: inferredCountry,
    currency,
    collectionNetwork: resolvedMeta.collectionNetwork,
    payoutNetwork: resolvedMeta.payoutNetwork
  };
}
var depositAccountsStore = [];
try {
  if (fs8.existsSync(DEPOSIT_ACCOUNTS_FILE)) {
    const parsed = JSON.parse(fs8.readFileSync(DEPOSIT_ACCOUNTS_FILE, "utf8"));
    if (Array.isArray(parsed)) {
      depositAccountsStore = parsed;
    }
  }
} catch {
  depositAccountsStore = [];
}
var manualDepositsStore = [];
try {
  if (fs8.existsSync(MANUAL_DEPOSITS_FILE)) {
    const parsed = JSON.parse(fs8.readFileSync(MANUAL_DEPOSITS_FILE, "utf8"));
    if (Array.isArray(parsed)) {
      manualDepositsStore = parsed;
    }
  }
} catch {
  manualDepositsStore = [];
}
function persistDepositAccountsSync() {
  try {
    if (!fs8.existsSync(DATA_DIR2)) fs8.mkdirSync(DATA_DIR2, { recursive: true });
    fs8.writeFileSync(DEPOSIT_ACCOUNTS_FILE, JSON.stringify(depositAccountsStore, null, 2), { mode: 384 });
  } catch {
  }
}
function persistManualDepositsSync() {
  try {
    if (!fs8.existsSync(DATA_DIR2)) fs8.mkdirSync(DATA_DIR2, { recursive: true });
    fs8.writeFileSync(MANUAL_DEPOSITS_FILE, JSON.stringify(manualDepositsStore.slice(0, 500), null, 2), { mode: 384 });
  } catch {
  }
}
function getGatewayRuntimeConfig(provider) {
  const saved = adminIntegrationsStore.payment.gateways[provider] || defaultGatewayFor(provider);
  const apiKey = String(saved.apiKey || "").trim();
  const secretKey = String(saved.secretKey || "").trim();
  const webhookSecret = String(saved.webhookSecret || "").trim();
  const usingEnvCredentials = false;
  const resolvedBaseUrl = saved.baseUrl;
  const resolvedEnv = saved.environment;
  const effectiveEnabled = Boolean(saved.enabled);
  const paybillCode = String(saved.paybillCode || "").trim();
  const tillCode = String(saved.tillCode || "").trim();
  const defaultMerchantType = saved.defaultMerchantType === "till" ? "till" : "paybill";
  const rawMerchantCode = String(saved.merchantCode || "").trim();
  const merchantCode = provider === "sasapay" ? (defaultMerchantType === "till" ? tillCode || paybillCode : paybillCode || tillCode) || rawMerchantCode : rawMerchantCode;
  const shortcode = String(saved.shortcode || "").trim();
  const passkey = String(saved.passkey || "").trim();
  const depositCredentialsReady = provider === "sasapay" ? Boolean(apiKey && secretKey && merchantCode) : provider === "astropay" ? Boolean(apiKey && secretKey) : provider === "paystack" ? Boolean(secretKey || apiKey) : provider === "daraja" ? Boolean(apiKey && secretKey && shortcode && passkey) : Boolean(apiKey);
  const withdrawCredentialsReady = provider === "sasapay" ? Boolean(apiKey && secretKey && merchantCode) : provider === "astropay" ? Boolean(apiKey && secretKey) : provider === "paystack" ? Boolean(secretKey) : provider === "daraja" ? Boolean(apiKey && secretKey && shortcode && saved.initiatorName && saved.securityCredential) : Boolean(secretKey || apiKey);
  const depositConfigured = Boolean(effectiveEnabled && saved.allowDeposit && depositCredentialsReady);
  const withdrawConfigured = Boolean(effectiveEnabled && saved.allowWithdraw && withdrawCredentialsReady);
  return {
    ...saved,
    enabled: effectiveEnabled,
    environment: resolvedEnv,
    baseUrl: resolvedBaseUrl,
    apiKey,
    secretKey,
    webhookSecret,
    usingEnvCredentials,
    merchantCode,
    paybillCode,
    tillCode,
    defaultMerchantType,
    shortcode,
    passkey,
    depositCredentialsReady,
    withdrawCredentialsReady,
    depositConfigured,
    withdrawConfigured
  };
}
function getActiveGatewayList() {
  return [getGatewayRuntimeConfig("sasapay"), getGatewayRuntimeConfig("astropay")];
}
function resolvePaymentConfig(operation, requestedProvider) {
  const reqId = String(requestedProvider || "").trim().toLowerCase();
  if (reqId === "astropay" || reqId === "sasapay") {
    const chosen = getGatewayRuntimeConfig(reqId);
    if (operation === "deposit" ? chosen.depositConfigured : chosen.withdrawConfigured) {
      return chosen;
    }
  }
  const primaryId = adminIntegrationsStore.payment.primaryProvider;
  if (primaryId === "astropay" || primaryId === "sasapay") {
    const primary = getGatewayRuntimeConfig(primaryId);
    if (operation === "deposit" ? primary.depositConfigured : primary.withdrawConfigured) {
      return primary;
    }
  }
  const sasa = getGatewayRuntimeConfig("sasapay");
  const astro = getGatewayRuntimeConfig("astropay");
  if (operation === "deposit") {
    if (sasa.depositConfigured) return sasa;
    if (astro.depositConfigured) return astro;
    return sasa;
  }
  if (sasa.withdrawConfigured) return sasa;
  if (astro.withdrawConfigured) return astro;
  return sasa;
}
function getPaymentConfig() {
  const primary = resolvePaymentConfig("deposit");
  const all = getActiveGatewayList();
  const depositConfigured = all.some((g) => g.depositConfigured);
  const withdrawConfigured = all.some((g) => g.withdrawConfigured);
  const webhookConfigured = all.some(
    (g) => g.enabled && Boolean(g.callbackUrl || g.webhookSecret)
  );
  const activeGateways = all.filter((g) => g.depositConfigured || g.withdrawConfigured).map((g) => ({
    id: g.provider,
    label: g.label,
    allowDeposit: g.depositConfigured,
    allowWithdraw: g.withdrawConfigured,
    depositConfigured: g.depositConfigured,
    withdrawConfigured: g.withdrawConfigured
  }));
  return {
    ...primary,
    depositConfigured,
    withdrawConfigured,
    webhookConfigured,
    activeGateways
  };
}
function getSportsConfig() {
  const saved = adminIntegrationsStore.sports;
  const fallbackBase = sanitizeExternalApiBaseUrl(
    process.env.SPORTS_API_BASE_URL,
    ""
  );
  const rawFixturesEndpoint = sanitizeApiPath(
    saved.fixturesEndpoint,
    "/api/v1/fixtures?sport={sport}&date={date}&limit=500"
  );
  const upgradedFixturesEndpoint = (saved.provider || "sportscore") === "sportscore" && rawFixturesEndpoint.includes("/api/v1/fixtures") && !rawFixturesEndpoint.includes("limit=") ? `${rawFixturesEndpoint}${rawFixturesEndpoint.includes("?") ? "&" : "?"}limit=500` : rawFixturesEndpoint;
  return {
    provider: saved.provider || "sportscore",
    baseUrl: sanitizeExternalApiBaseUrl(saved.baseUrl, fallbackBase),
    apiKey: (saved.apiKey || process.env.SPORTSCORE_API_KEY || "").trim(),
    apiKeyHeader: sanitizeHeaderName(saved.apiKeyHeader, "X-Api-Key"),
    liveEndpoint: sanitizeApiPath(saved.liveEndpoint, "/api/v1/{sport}/live"),
    fixturesEndpoint: upgradedFixturesEndpoint
  };
}
function isSafeReference(ref) {
  return /^[a-zA-Z0-9_-]{3,80}$/.test(ref);
}
function clampOdds(val) {
  return Math.max(1.04, Math.min(25, Number(val.toFixed(2))));
}
function deriveMarketsFrom1X2(id, o1, ox, o2, overOdds, underOdds) {
  const p1 = 1 / o1;
  const px = 1 / ox;
  const p2 = 1 / o2;
  const dc1x = clampOdds(1 / Math.min(0.95, (p1 + px) * 0.96));
  const dc12 = clampOdds(1 / Math.min(0.95, (p1 + p2) * 0.96));
  const dcx2 = clampOdds(1 / Math.min(0.95, (px + p2) * 0.96));
  const gg = clampOdds(overOdds * 0.94);
  const ng = clampOdds(underOdds * 0.96);
  return {
    "1X2": [
      { id: `${id}-1`, label: "Home Win (1)", shortLabel: "1", odds: o1, market: "1X2" },
      { id: `${id}-X`, label: "Draw (X)", shortLabel: "X", odds: ox, market: "1X2" },
      { id: `${id}-2`, label: "Away Win (2)", shortLabel: "2", odds: o2, market: "1X2" }
    ],
    DC: [
      { id: `${id}-1X`, label: "Home or Draw (1X)", shortLabel: "1X", odds: dc1x, market: "DC" },
      { id: `${id}-12`, label: "Home or Away (12)", shortLabel: "12", odds: dc12, market: "DC" },
      { id: `${id}-X2`, label: "Draw or Away (X2)", shortLabel: "X2", odds: dcx2, market: "DC" }
    ],
    OU25: [
      { id: `${id}-O25`, label: "Over 2.5 Goals", shortLabel: "Ov 2.5", odds: overOdds, market: "OU25" },
      { id: `${id}-U25`, label: "Under 2.5 Goals", shortLabel: "Un 2.5", odds: underOdds, market: "OU25" }
    ],
    BTTS: [
      { id: `${id}-GG`, label: "Both Teams Score (GG)", shortLabel: "GG", odds: gg, market: "BTTS" },
      { id: `${id}-NG`, label: "No Goal-Goal (NG)", shortLabel: "NG", odds: ng, market: "BTTS" }
    ]
  };
}
var SPORTSCORE_SPORTS = [
  "football",
  "basketball",
  "tennis",
  "rugby",
  "cricket",
  "hockey",
  "handball",
  "table_tennis",
  "esoccer",
  "baseball",
  "american_football",
  "volleyball",
  "mma"
];
function getSportDurationMs(sport) {
  switch (sport) {
    case "football":
      return 115 * 6e4;
    case "basketball":
      return 140 * 6e4;
    case "tennis":
      return 120 * 6e4;
    case "rugby":
      return 105 * 6e4;
    case "cricket":
      return 210 * 6e4;
    case "hockey":
      return 150 * 6e4;
    case "handball":
      return 95 * 6e4;
    case "table_tennis":
      return 45 * 6e4;
    case "esoccer":
      return 18 * 6e4;
    case "baseball":
      return 190 * 6e4;
    case "american_football":
      return 195 * 6e4;
    case "volleyball":
      return 110 * 6e4;
    case "mma":
      return 30 * 6e4;
    case "virtuals":
      return 3 * 6e4;
    default:
      return 115 * 6e4;
  }
}
function formatNairobiDateTime(ms) {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Nairobi",
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).formatToParts(new Date(ms));
    const get = (t) => parts.find((p) => p.type === t)?.value || "00";
    return `${get("day")}/${get("month")}, ${get("hour")}:${get("minute")}`;
  } catch {
    return "Upcoming";
  }
}
var sportScoreOutcomeIndex = /* @__PURE__ */ new Map();
function normalizeTeamMatchKey(home, away) {
  return `${home.trim().toLowerCase()}::${away.trim().toLowerCase()}`;
}
function deterministicFallbackOdds(seedStr) {
  let hash = 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) % 1e3;
  }
  const o1 = clampOdds(1.55 + hash % 180 / 100);
  const ox = clampOdds(3.05 + hash % 90 / 100);
  const o2 = clampOdds(1.85 + (999 - hash) % 240 / 100);
  const over = clampOdds(1.65 + hash % 65 / 100);
  const under = clampOdds(1.72 + (hash + 37) % 65 / 100);
  return { o1, ox, o2, over, under };
}
function getNairobiDateISO(offsetDays = 0) {
  const target = new Date(Date.now() + offsetDays * 864e5);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(target);
}
function safeHttpUrl(raw) {
  if (typeof raw !== "string") return void 0;
  const trimmed = raw.trim();
  if (!trimmed) return void 0;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    return void 0;
  }
  return void 0;
}
function parseScoreNumber(raw) {
  if (raw === null || raw === void 0) return void 0;
  const str = String(raw).trim();
  if (!str || str === "-") return void 0;
  const match = str.match(/^(\d+)/);
  if (!match) return void 0;
  const num = Number(match[1]);
  return Number.isFinite(num) ? num : void 0;
}
var sleepMs = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function fetchSportScoreEndpoint(endpointPath, overrideConfig) {
  const cfg = overrideConfig || getSportsConfig();
  const headers = {
    Accept: "application/json",
    "User-Agent": "Mozilla/5.0 (compatible; SwariBetBot/1.0; +https://swaribet.shop)"
  };
  if (cfg.apiKey) {
    if (cfg.apiKeyHeader.toLowerCase() === "authorization" && !cfg.apiKey.toLowerCase().startsWith("bearer ")) {
      headers[cfg.apiKeyHeader] = `Bearer ${cfg.apiKey}`;
    } else {
      headers[cfg.apiKeyHeader] = cfg.apiKey;
    }
  }
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const res = await fetch(`${cfg.baseUrl}${endpointPath}`, {
        headers,
        signal: AbortSignal.timeout(8500)
      });
      if ((res.status === 429 || res.status === 503) && attempt < 2) {
        await sleepMs(attempt === 0 ? 550 : 1250);
        continue;
      }
      if (!res.ok) return [];
      const json = await res.json();
      if (Array.isArray(json)) return json;
      if (Array.isArray(json?.matches)) return json.matches;
      if (Array.isArray(json?.response)) return json.response;
      if (Array.isArray(json?.data)) return json.data;
      return [];
    } catch {
      if (attempt < 2) {
        await sleepMs(400);
        continue;
      }
      return [];
    }
  }
  return [];
}
function parseMatchStartMs(ev, isLive) {
  if (ev.time) {
    const parsed = new Date(ev.time).getTime();
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }
  if (isLive) {
    const liveMin = parseInt(String(ev.live_minute || "25"), 10);
    const elapsedMin = Number.isFinite(liveMin) && liveMin > 0 ? liveMin : 25;
    return Date.now() - elapsedMin * 6e4;
  }
  return 0;
}
function getServerLeaguePriorityRank(leagueRaw, countryRaw, isPopular) {
  const lg = String(leagueRaw || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const ct = String(countryRaw || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const isEngland = ct === "england" || ct === "uk" || lg.startsWith("english") || lg.startsWith("efl");
  if (lg === "englishpremierleague" || lg === "premierleague" && (!ct || ct === "england")) return 1;
  if (lg === "eflchampionship" || lg === "englishfootballleaguechampionship" || lg === "englishchampionship" || lg === "championship" && (!ct || isEngland)) {
    return 2;
  }
  if (lg === "eflleagueone" || lg === "englishfootballleagueone" || lg === "englishleagueone" || lg === "leagueone" && (!ct || isEngland)) {
    return 3;
  }
  if (lg === "eflleaguetwo" || lg === "englishfootballleaguetwo" || lg === "englishleaguetwo" || lg === "leaguetwo" && (!ct || isEngland)) {
    return 4;
  }
  if ((lg === "englishnationalleague" || lg === "nationalleague" && (!ct || isEngland)) && !lg.includes("north") && !lg.includes("south")) {
    return 5;
  }
  if (lg.includes("nationalleaguenorth") || lg.includes("nationalleaguesouth") || lg.includes("nationalleague") && (lg.includes("north") || lg.includes("south"))) {
    return 6;
  }
  if (lg.includes("championsleague") && !lg.includes("women") && !lg.includes("youth")) return 7;
  if (lg.includes("europaleague") || lg.includes("conferenceleague")) return 8;
  if (lg === "laliga" || lg === "spanishlaliga" || lg.includes("laliga") && !lg.includes("2") && !lg.includes("women")) return 9;
  if (lg === "seriea" || lg === "italianseriea") return 10;
  if (lg === "bundesliga" || lg === "germanbundesliga") return 11;
  if (lg === "ligue1" || lg === "frenchligue1" || lg.includes("coupedefrance")) return 12;
  if (lg.includes("fkfpremier") || lg.includes("premierleague") && ct === "kenya") return 13;
  if (lg.includes("eredivisie") || lg.includes("primeiraliga") || lg.includes("belgianproleague") || lg === "laliga2" || lg.includes("segundadivision")) {
    return 14;
  }
  if (lg.includes("cafchampions") || lg.includes("cafconfederation") || lg.includes("superleague")) return 15;
  if (lg === "nba" || lg.includes("euroleague") || lg.includes("atp") || lg.includes("ipl")) return 16;
  return isPopular ? 40 : 100;
}
var EXCLUDED_STATUS_TEXT_RE = /\b(finished|ended|ft|aet|pen|cancelled|canceled|postponed|delayed|abandoned|abnormal|suspended|interrupted|walkover|awarded|to be determined|tbd|end of day|stumps|not played|retired)\b/i;
function isFreshSportsbookMatch(match, nowMs = Date.now()) {
  if (match.isFinished) return false;
  const startMs = typeof match.startTimeMs === "number" && Number.isFinite(match.startTimeMs) ? match.startTimeMs : 0;
  if (match.isLive) {
    if (startMs <= 0) return true;
    const maxLiveAgeMs = match.sport === "cricket" ? 48 * 36e5 : 4 * 36e5;
    return nowMs - startMs <= maxLiveAgeMs;
  }
  return startMs >= nowMs;
}
function buildSportScoreMatchId(sport, ev, homeName, awayName, startTimeMs) {
  const slugBase = ev.url || `${sport}-${ev.home_slug || homeName}-${ev.away_slug || awayName}-${ev.time || ""}`;
  const slugPart = slugBase.replace(/[^a-zA-Z0-9_-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 56);
  const compKey = String(ev.competition_slug || ev.competition || "").trim().toLowerCase();
  const timeBucket = startTimeMs > 0 ? Math.floor(startTimeMs / 6e4) : 0;
  const hashSeed2 = `${sport}|${ev.url || ""}|${compKey}|${homeName.toLowerCase()}|${awayName.toLowerCase()}|${timeBucket}`;
  const shortHash = crypto7.createHash("sha1").update(hashSeed2).digest("hex").slice(0, 8);
  return `sc-${sport}-${slugPart || "match"}-${shortHash}`;
}
function recordSportScoreOutcome(sport, ev) {
  const homeName = String(ev.home || "").trim();
  const awayName = String(ev.away || "").trim();
  if (!homeName || !awayName) return;
  const rawStatus = String(ev.status || "").toLowerCase();
  if (rawStatus === "cancelled" || rawStatus === "postponed") return;
  const isFinished = rawStatus === "finished" || rawStatus === "ended" || rawStatus === "ft" || rawStatus === "aet" || rawStatus === "pen";
  const isLive = !isFinished && rawStatus === "live";
  const startTimeMs = parseMatchStartMs(ev, isLive || isFinished);
  const cleanId = buildSportScoreMatchId(sport, ev, homeName, awayName, startTimeMs);
  const endTimeMs = startTimeMs + getSportDurationMs(sport);
  const liveMinStr = ev.live_minute !== null && ev.live_minute !== void 0 && String(ev.live_minute).trim() !== "" ? `${String(ev.live_minute).trim()}'` : void 0;
  const rec = {
    id: cleanId,
    sport,
    homeTeam: homeName,
    awayTeam: awayName,
    status: isFinished ? "finished" : isLive ? "live" : "upcoming",
    liveMinute: isLive ? liveMinStr || ev.status_text || "Live" : isFinished ? "FT" : void 0,
    homeScore: parseScoreNumber(ev.home_score),
    awayScore: parseScoreNumber(ev.away_score),
    startTimeMs,
    endTimeMs,
    updatedAt: Date.now()
  };
  sportScoreOutcomeIndex.set(cleanId, rec);
  sportScoreOutcomeIndex.set(normalizeTeamMatchKey(homeName, awayName), rec);
}
function mapSportScoreMatch(sport, ev) {
  recordSportScoreOutcome(sport, ev);
  const status = String(ev.status || "").toLowerCase().trim();
  const statusText = String(ev.status_text || "").trim();
  if (status === "finished" || status === "ended" || status === "ft" || status === "aet" || status === "pen" || status === "cancelled" || status === "canceled" || status === "postponed" || status === "delayed" || status === "abandoned" || status === "abnormal" || status === "suspended" || EXCLUDED_STATUS_TEXT_RE.test(statusText)) {
    return null;
  }
  const homeName = String(ev.home || "").trim();
  const awayName = String(ev.away || "").trim();
  if (!homeName || !awayName) return null;
  const isLive = status === "live";
  const now = Date.now();
  const startTimeMs = parseMatchStartMs(ev, isLive);
  if (!isLive) {
    if (!startTimeMs || startTimeMs < now) return null;
    if (startTimeMs > now + 7 * 864e5) return null;
  } else {
    const maxLiveAgeMs = sport === "cricket" ? 12 * 36e5 : 4 * 36e5;
    if (startTimeMs > 0 && now - startTimeMs > maxLiveAgeMs) return null;
  }
  const cleanId = buildSportScoreMatchId(sport, ev, homeName, awayName, startTimeMs);
  const odds = deterministicFallbackOdds(`${sport}-${homeName}-${awayName}`);
  const endTimeMs = startTimeMs + getSportDurationMs(sport);
  const startTimeLabel = formatNairobiDateTime(startTimeMs);
  const endTimeLabel = formatNairobiDateTime(endTimeMs);
  const liveMinStr = ev.live_minute !== null && ev.live_minute !== void 0 && String(ev.live_minute).trim() !== "" ? `${String(ev.live_minute).trim()}'` : void 0;
  const liveMinute = isLive ? liveMinStr || statusText || "Live" : void 0;
  const drawOdds = sport === "football" ? odds.ox : sport === "cricket" ? 14 : sport === "basketball" ? 12.5 : 18;
  const detailPath = typeof ev.url === "string" && /^\/[a-z]+\/match\/[a-z0-9\-_]+\/[a-z0-9]+\/?$/i.test(ev.url.trim()) ? ev.url.trim() : void 0;
  const leagueName = String(ev.competition || sport.toUpperCase());
  const countryName = String(ev.country || "International") || "International";
  const leagueRank = getServerLeaguePriorityRank(leagueName, countryName, Boolean(ev.competition_popular));
  const isHighlightLeague = Boolean(ev.competition_popular || leagueRank <= 15);
  return {
    _ts: startTimeMs,
    _popular: isHighlightLeague,
    _leagueRank: leagueRank,
    item: {
      id: cleanId,
      sport,
      league: leagueName,
      country: countryName,
      leagueLogo: safeHttpUrl(ev.competition_logo),
      countryLogo: safeHttpUrl(ev.country_logo),
      competitionSlug: typeof ev.competition_slug === "string" ? ev.competition_slug.slice(0, 80) : void 0,
      detailPath,
      homeTeam: homeName,
      awayTeam: awayName,
      homeLogo: safeHttpUrl(ev.home_logo),
      awayLogo: safeHttpUrl(ev.away_logo),
      kickoff: isLive ? "Live" : startTimeLabel,
      startTimeMs,
      endTimeMs,
      startTimeLabel,
      endTimeLabel,
      isLive,
      isFinished: false,
      liveMinute,
      homeScore: isLive ? parseScoreNumber(ev.home_score) : void 0,
      awayScore: isLive ? parseScoreNumber(ev.away_score) : void 0,
      marketCount: sport === "football" ? 54 : sport === "basketball" ? 17 : 10,
      boosted: Boolean(isLive || isHighlightLeague),
      source: "sportscore",
      markets: deriveMarketsFrom1X2(cleanId, odds.o1, drawOdds, odds.o2, odds.over, odds.under)
    }
  };
}
var sportScoreInFlight = null;
var staleSportsbookSnapshot = null;
function resolveSportsEndpointPath(template, sport, dateIso) {
  return template.replace(/\{sport\}/g, encodeURIComponent(sport)).replace(/\{date\}/g, encodeURIComponent(dateIso || getNairobiDateISO(0)));
}
function triggerSportsbookRefresh() {
  if (sportScoreInFlight) {
    return sportScoreInFlight;
  }
  const sportsCfg = getSportsConfig();
  const key = "sportscore_all_matches_v4";
  const useCustomFeed = sportsCfg.provider === "custom" && Boolean(sportsCfg.baseUrl) && !sportsCfg.baseUrl.includes("sportscore.com");
  sportScoreInFlight = (async () => {
    try {
      const todayIso = getNairobiDateISO(0);
      const freeFeeds = await fetchAllFreeForeverWorldwideFeeds().catch(() => null);
      const dedupedBySport = /* @__PURE__ */ new Map();
      const finishedFootballMap = /* @__PURE__ */ new Map();
      for (const sport of SPORTSCORE_SPORTS) {
        dedupedBySport.set(
          sport,
          /* @__PURE__ */ new Map()
        );
      }
      const activeFreeSources = [];
      if (useCustomFeed) {
        activeFreeSources.push("custom");
        for (const sport of SPORTSCORE_SPORTS) {
          const sportMap = dedupedBySport.get(sport);
          const liveRows = await fetchSportScoreEndpoint(
            resolveSportsEndpointPath(sportsCfg.liveEndpoint, sport),
            sportsCfg
          );
          for (const raw of liveRows) {
            const mapped = mapSportScoreMatch(sport, raw);
            if (mapped) {
              sportMap.set(mapped.item.id, { priority: 10, ...mapped });
            }
          }
        }
      }
      if (freeFeeds) {
        if (freeFeeds.sourceCounts.livescore > 0) activeFreeSources.push("livescore");
        if (freeFeeds.sourceCounts.espn > 0) activeFreeSources.push("espn");
        if (freeFeeds.sourceCounts.openligadb > 0) activeFreeSources.push("openligadb");
        if (freeFeeds.sourceCounts.thesportsdb > 0) activeFreeSources.push("thesportsdb");
        const recordFreeOutcome = (ev) => {
          const endTimeMs = ev.startTimeMs + getSportDurationMs(ev.sport);
          const rec = {
            id: ev.id,
            sport: ev.sport,
            homeTeam: ev.homeTeam,
            awayTeam: ev.awayTeam,
            status: ev.isFinished ? "finished" : ev.isLive ? "live" : "upcoming",
            liveMinute: ev.liveMinute,
            homeScore: ev.homeScore,
            awayScore: ev.awayScore,
            startTimeMs: ev.startTimeMs,
            endTimeMs,
            updatedAt: Date.now()
          };
          sportScoreOutcomeIndex.set(ev.id, rec);
          const fuzzyKey = normalizeTeamMatchKey(ev.homeTeam, ev.awayTeam);
          const existingOutcome = sportScoreOutcomeIndex.get(fuzzyKey);
          if (!existingOutcome || ev.isFinished || ev.isLive && existingOutcome.status === "upcoming") {
            sportScoreOutcomeIndex.set(fuzzyKey, rec);
          }
        };
        for (const ev of freeFeeds.activeMatches) {
          recordFreeOutcome(ev);
          const sportMap = dedupedBySport.get(ev.sport);
          if (!sportMap) continue;
          const cleanClubToken = (raw) => raw.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\b(fc|cf|rc|sc|ac|bc|cd|ud|sd|ca|fk|sk|nk|sv|as|ss|us|afc|cfc|sfc|vfl|vfb|tsg|rcd|cp|ec)\b/g, " ").replace(/[^a-z0-9]+/g, "").trim();
          const teamsMatchFuzzy = (a, b) => {
            const ca = cleanClubToken(a);
            const cb = cleanClubToken(b);
            if (!ca || !cb) return false;
            if (ca === cb) return true;
            const shorter = ca.length <= cb.length ? ca : cb;
            const longer = ca.length > cb.length ? ca : cb;
            return shorter.length >= 5 && longer.includes(shorter);
          };
          const fuzzyKey = normalizeTeamMatchKey(ev.homeTeam, ev.awayTeam);
          let matchedExisting;
          for (const existing of sportMap.values()) {
            const timeDiff = Math.abs((existing._ts || 0) - ev.startTimeMs);
            if (timeDiff > 36 * 36e5) continue;
            const exKey = normalizeTeamMatchKey(existing.item.homeTeam, existing.item.awayTeam);
            if (exKey === fuzzyKey || timeDiff <= 4 * 36e5 && teamsMatchFuzzy(existing.item.homeTeam, ev.homeTeam) && teamsMatchFuzzy(existing.item.awayTeam, ev.awayTeam)) {
              matchedExisting = existing;
              break;
            }
          }
          if (matchedExisting) {
            if (ev.realOdds) {
              const fallback2 = deterministicFallbackOdds(`${ev.sport}-${ev.homeTeam}-${ev.awayTeam}`);
              const drawOdds2 = ev.sport === "football" ? ev.realOdds.ox ?? fallback2.ox : ev.sport === "cricket" ? 14 : ev.sport === "basketball" ? 12.5 : 18;
              matchedExisting.item.markets = deriveMarketsFrom1X2(
                matchedExisting.item.id,
                ev.realOdds.o1,
                drawOdds2,
                ev.realOdds.o2,
                ev.realOdds.over ?? fallback2.over,
                ev.realOdds.under ?? fallback2.under
              );
              matchedExisting.item.oddsProvider = ev.realOdds.provider || "ESPN";
            }
            if (!matchedExisting.item.homeLogo && ev.homeLogo) {
              matchedExisting.item.homeLogo = ev.homeLogo;
            }
            if (!matchedExisting.item.awayLogo && ev.awayLogo) {
              matchedExisting.item.awayLogo = ev.awayLogo;
            }
            if (ev.isLive && !matchedExisting.item.isLive) {
              matchedExisting.item.isLive = true;
              matchedExisting.item.kickoff = "Live";
              matchedExisting.item.liveMinute = ev.liveMinute || "Live";
              if (ev.homeScore !== void 0) matchedExisting.item.homeScore = ev.homeScore;
              if (ev.awayScore !== void 0) matchedExisting.item.awayScore = ev.awayScore;
            }
            continue;
          }
          const fallback = deterministicFallbackOdds(`${ev.sport}-${ev.homeTeam}-${ev.awayTeam}`);
          const o1 = ev.realOdds?.o1 ?? fallback.o1;
          const o2 = ev.realOdds?.o2 ?? fallback.o2;
          const drawOdds = ev.sport === "football" ? ev.realOdds?.ox ?? fallback.ox : ev.sport === "cricket" ? 14 : ev.sport === "basketball" ? 12.5 : 18;
          const endTimeMs = ev.startTimeMs + getSportDurationMs(ev.sport);
          const startTimeLabel = formatNairobiDateTime(ev.startTimeMs);
          const endTimeLabel = formatNairobiDateTime(endTimeMs);
          const leagueRank = getServerLeaguePriorityRank(ev.league, ev.country, Boolean(ev.popular));
          const isHighlightLeague = Boolean(ev.popular || leagueRank <= 15);
          sportMap.set(ev.id, {
            priority: ev.isLive ? 9 : ev.realOdds ? 8 : 5,
            _ts: ev.startTimeMs,
            _popular: isHighlightLeague,
            _leagueRank: leagueRank,
            item: {
              id: ev.id,
              sport: ev.sport,
              league: ev.league,
              country: ev.country,
              leagueLogo: ev.leagueLogo,
              homeTeam: ev.homeTeam,
              awayTeam: ev.awayTeam,
              homeLogo: ev.homeLogo,
              awayLogo: ev.awayLogo,
              kickoff: ev.isLive ? "Live" : startTimeLabel,
              startTimeMs: ev.startTimeMs,
              endTimeMs,
              startTimeLabel,
              endTimeLabel,
              isLive: ev.isLive,
              isFinished: false,
              liveMinute: ev.isLive ? ev.liveMinute || "Live" : void 0,
              livePeriod: ev.isLive ? ev.livePeriod : void 0,
              liveStatsSyncedAtMs: ev.isLive ? ev.liveStatsSyncedAtMs : void 0,
              liveCorners: ev.isLive ? ev.liveCorners : void 0,
              liveYellows: ev.isLive ? ev.liveYellows : void 0,
              liveReds: ev.isLive ? ev.liveReds : void 0,
              homeScore: ev.isLive ? ev.homeScore : void 0,
              awayScore: ev.isLive ? ev.awayScore : void 0,
              marketCount: ev.sport === "football" ? 54 : ev.sport === "basketball" ? 17 : 10,
              boosted: Boolean(ev.isLive || isHighlightLeague),
              source: ev.source,
              oddsProvider: ev.realOdds?.provider,
              markets: deriveMarketsFrom1X2(
                ev.id,
                o1,
                drawOdds,
                o2,
                ev.realOdds?.over ?? fallback.over,
                ev.realOdds?.under ?? fallback.under
              )
            }
          });
        }
        for (const fin of freeFeeds.finishedFootball) {
          recordFreeOutcome(fin);
          if (fin.homeScore === void 0 || fin.awayScore === void 0) continue;
          const fDedupe = `${normalizeTeamMatchKey(fin.homeTeam, fin.awayTeam)}:${Math.floor(fin.startTimeMs / 864e5)}`;
          if (!finishedFootballMap.has(fDedupe)) {
            finishedFootballMap.set(fDedupe, {
              id: fin.id,
              league: fin.league,
              country: fin.country,
              leagueLogo: fin.leagueLogo,
              countryLogo: void 0,
              homeTeam: fin.homeTeam,
              awayTeam: fin.awayTeam,
              homeLogo: fin.homeLogo,
              awayLogo: fin.awayLogo,
              homeScore: fin.homeScore,
              awayScore: fin.awayScore,
              statusText: fin.statusText || "FT",
              startTimeMs: fin.startTimeMs,
              startTimeLabel: formatNairobiDateTime(fin.startTimeMs),
              detailPath: void 0,
              _popular: Boolean(fin.popular)
            });
          }
        }
      }
      const combined = [];
      const getEatDay = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi" }).format(new Date(ms));
      for (const sport of SPORTSCORE_SPORTS) {
        const perSportLimit = sport === "football" ? 600 : sport === "basketball" ? 240 : sport === "hockey" ? 120 : 90;
        const entries = Array.from(dedupedBySport.get(sport)?.values() || []);
        entries.sort((a, b) => {
          if (a.item.isLive !== b.item.isLive) return a.item.isLive ? -1 : 1;
          const aToday = getEatDay(a._ts) === todayIso;
          const bToday = getEatDay(b._ts) === todayIso;
          if (aToday !== bToday) return aToday ? -1 : 1;
          if (a._leagueRank !== b._leagueRank) return a._leagueRank - b._leagueRank;
          if (a._popular !== b._popular) return a._popular ? -1 : 1;
          return a._ts - b._ts;
        });
        combined.push(...entries.slice(0, perSportLimit));
      }
      const sportOrderRank = (s) => {
        const idx = SPORTSCORE_SPORTS.indexOf(s);
        return idx >= 0 ? idx : 99;
      };
      combined.sort((a, b) => {
        if (a.item.isLive !== b.item.isLive) return a.item.isLive ? -1 : 1;
        const ra = sportOrderRank(a.item.sport);
        const rb = sportOrderRank(b.item.sport);
        if (ra !== rb) return ra - rb;
        const aToday = getEatDay(a._ts) === todayIso;
        const bToday = getEatDay(b._ts) === todayIso;
        if (aToday !== bToday) return aToday ? -1 : 1;
        if (a._leagueRank !== b._leagueRank) return a._leagueRank - b._leagueRank;
        if (a._popular !== b._popular) return a._popular ? -1 : 1;
        return a._ts - b._ts;
      });
      const finishedMatches = Array.from(finishedFootballMap.values()).sort((a, b) => {
        if (a._popular !== b._popular) return a._popular ? -1 : 1;
        return b.startTimeMs - a.startTimeMs;
      }).slice(0, 140).map(({ _popular, ...rest }) => rest);
      const result = {
        matches: combined.map((entry) => entry.item),
        finishedMatches,
        footballProvider: activeFreeSources.join("+")
      };
      cache.set(key, { expiresAt: Date.now() + 9e4, data: result });
      if (result.matches.length > 0 || !staleSportsbookSnapshot) {
        staleSportsbookSnapshot = result;
      }
      return result;
    } finally {
      sportScoreInFlight = null;
    }
  })();
  return sportScoreInFlight;
}
async function getLiveSportsbookMatches() {
  const key = "sportscore_all_matches_v4";
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) {
    return hit.data;
  }
  if (staleSportsbookSnapshot && staleSportsbookSnapshot.matches.length > 0) {
    void triggerSportsbookRefresh().catch(() => {
    });
    return staleSportsbookSnapshot;
  }
  return triggerSportsbookRefresh();
}
async function startServer() {
  const app = express();
  app.set("trust proxy", 1);
  app.use((req, res, next) => {
    let p = (req.path || "").toLowerCase();
    try {
      p = decodeURIComponent(req.path || "").toLowerCase();
    } catch {
      res.status(400).json({ ok: false, error: "Malformed URL path." });
      return;
    }
    if (p === "/private" || p.startsWith("/private/") || p === "/.data" || p.startsWith("/.data/") || p.includes("firebase-service-account") || p.includes("service-account.json")) {
      res.status(403).json({ ok: false, error: "Forbidden" });
      return;
    }
    next();
  });
  app.use(
    express.json({
      limit: "2mb",
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      }
    })
  );
  app.use((err, req, res, next) => {
    if (err && req.path.startsWith("/api/")) {
      const status = typeof err?.status === "number" ? err.status : 400;
      const msg = status === 413 ? "Request payload is too large." : "Invalid request body.";
      res.status(status).json({ ok: false, error: msg });
      return;
    }
    next(err);
  });
  const createFinancialRateLimiter = (opts) => {
    const buckets = /* @__PURE__ */ new Map();
    return (req, res, next) => {
      const authUser = req.authUser;
      const rawKey = authUser?.uid || String(req.headers["x-forwarded-for"] || req.ip || "anon").split(",")[0].trim();
      const key = `${opts.name}:${rawKey}`;
      const now = Date.now();
      const cutoff = now - opts.windowMs;
      const list = (buckets.get(key) || []).filter((ts) => ts > cutoff);
      if (list.length >= opts.max) {
        res.status(429).json({
          ok: false,
          code: "rate_limited",
          error: "Too many financial requests. Please wait a moment and try again."
        });
        return;
      }
      list.push(now);
      buckets.set(key, list);
      if (buckets.size > 5e3) {
        for (const [k, v] of buckets.entries()) {
          if (v.length === 0 || v[v.length - 1] <= cutoff) buckets.delete(k);
        }
      }
      next();
    };
  };
  const walletWriteRateLimit = createFinancialRateLimiter({ windowMs: 1e4, max: 30, name: "wallet_write" });
  const withdrawRateLimit = createFinancialRateLimiter({ windowMs: 6e4, max: 6, name: "withdraw" });
  const adminWalletRateLimit = createFinancialRateLimiter({ windowMs: 6e4, max: 30, name: "admin_wallet" });
  const durableWallet = new DurableWalletService({
    getPrimaryAdapter: async () => {
      const db = await getPrimaryAdminDb();
      return db ? wrapFirestoreAdmin(db) : null;
    },
    onCommittedMirror: async (account) => {
      const availMajor = centsToMajor(account.availableBalance);
      const fakeMajor = centsToMajor(account.fakeBalance);
      const totalMajor = centsToMajor(account.availableBalance + account.fakeBalance);
      await Promise.allSettled([
        mirrorAdminDocSet("users", account.uid, {
          balance: totalMajor,
          realBalance: availMajor,
          fakeBalance: fakeMajor,
          reservedBalance: centsToMajor(account.reservedBalance),
          accountVersion: account.accountVersion
        }),
        mirrorAdminDocSet("playerSummaries", account.uid, {
          uid: account.uid,
          balance: totalMajor,
          realBalance: availMajor,
          fakeBalance: fakeMajor,
          reservedBalance: centsToMajor(account.reservedBalance),
          totalDeposited: centsToMajor(account.totalDeposits),
          totalWithdrawn: centsToMajor(account.totalWithdrawals),
          updatedAtIso: account.updatedAt
        })
      ]);
    },
    logMirrorFailure: (uid, err) => {
      console.error(
        `[durable-wallet] post-commit mirror failed uid=${uid} (primary transaction remains committed):`,
        err instanceof Error ? err.message : String(err)
      );
    }
  });
  app.get("/api/health", async (_req, res) => {
    const info = getPrimaryProjectInfo();
    const primaryDbReady = Boolean(await durableWallet.isAvailable());
    res.json({
      ok: true,
      service: "swaribet-api",
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      primaryDbConfigured: primaryDbReady,
      durableWalletMode: primaryDbReady ? "firestore-primary-transactions" : "awaiting-primary-service-account",
      primaryProjectId: info.projectId
    });
  });
  app.get("/api/crash/sync", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true, serverTime: Date.now() });
  });
  const dataDir = DATA_DIR2;
  const sharedSlipsFile = path8.join(dataDir, "shared_slips.json");
  const sharedSlips = /* @__PURE__ */ new Map();
  try {
    if (fs8.existsSync(sharedSlipsFile)) {
      const parsed = JSON.parse(fs8.readFileSync(sharedSlipsFile, "utf8"));
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item?.code && Array.isArray(item.selections)) {
            sharedSlips.set(item.code, item);
          }
        }
      }
    }
  } catch {
  }
  function persistSharedSlipsSync() {
    try {
      if (!fs8.existsSync(dataDir)) fs8.mkdirSync(dataDir, { recursive: true });
      fs8.writeFileSync(
        sharedSlipsFile,
        JSON.stringify(Array.from(sharedSlips.values()).slice(-1500))
      );
    } catch {
    }
  }
  app.post("/api/betslip/share", (req, res) => {
    const rawSelections = Array.isArray(req.body?.selections) ? req.body.selections : [];
    const stake = Math.max(10, Math.round(Number(req.body?.stake) || 100));
    if (rawSelections.length === 0 || rawSelections.length > 25) {
      res.status(400).json({ ok: false, error: "Include 1 to 25 selections to share a bet slip." });
      return;
    }
    const sanitized = rawSelections.slice(0, 25).map((s) => ({
      id: String(s.id || "").slice(0, 140),
      matchId: String(s.matchId || "").slice(0, 100),
      matchLabel: String(s.matchLabel || "Match").slice(0, 140),
      league: String(s.league || "Sportsbook").slice(0, 80),
      sport: typeof s.sport === "string" ? s.sport.slice(0, 24) : void 0,
      marketLabel: String(s.marketLabel || "1X2").slice(0, 40),
      pickLabel: String(s.pickLabel || "Selection").slice(0, 100),
      odds: Math.max(1.01, Math.min(1e4, Number(s.odds) || 1.5)),
      isLive: Boolean(s.isLive),
      startTimeMs: Number.isFinite(Number(s.startTimeMs)) ? Number(s.startTimeMs) : void 0,
      endTimeMs: Number.isFinite(Number(s.endTimeMs)) ? Number(s.endTimeMs) : void 0,
      startTimeLabel: typeof s.startTimeLabel === "string" ? s.startTimeLabel.slice(0, 40) : void 0,
      endTimeLabel: typeof s.endTimeLabel === "string" ? s.endTimeLabel.slice(0, 40) : void 0
    }));
    if (sharedSlips.size > 2e3) {
      const oldestKey = sharedSlips.keys().next().value;
      if (oldestKey) sharedSlips.delete(oldestKey);
    }
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "SW";
    for (let i = 0; i < 4; i += 1) {
      code += chars[crypto7.randomInt(0, chars.length)];
    }
    sharedSlips.set(code, {
      code,
      selections: sanitized,
      stake,
      createdAt: Date.now()
    });
    persistSharedSlipsSync();
    res.json({ ok: true, code, stake, selections: sanitized });
  });
  app.get("/api/betslip/share/:code", (req, res) => {
    const code = String(req.params.code || "").trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
    const record = sharedSlips.get(code);
    if (!record) {
      res.status(404).json({ ok: false, error: "Bet slip code not found or expired." });
      return;
    }
    res.json({ ok: true, ...record, slip: record });
  });
  const betMetaFile = path8.join(dataDir, "bet_metadata.json");
  const resolvedFixturesFile = path8.join(dataDir, "resolved_fixtures.json");
  const adminBetOverridesFile = path8.join(dataDir, "admin_bet_overrides.json");
  const betMetadataStore = /* @__PURE__ */ new Map();
  const resolvedFixtureStore = /* @__PURE__ */ new Map();
  const adminBetOverridesStore = /* @__PURE__ */ new Map();
  try {
    if (fs8.existsSync(betMetaFile)) {
      const parsed = JSON.parse(fs8.readFileSync(betMetaFile, "utf8"));
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item?.uid && item?.betId) {
            betMetadataStore.set(`${item.uid}:${item.betId}`, item);
          }
        }
      }
    }
    if (fs8.existsSync(resolvedFixturesFile)) {
      const parsed = JSON.parse(fs8.readFileSync(resolvedFixturesFile, "utf8"));
      if (Array.isArray(parsed)) {
        for (const [k, v] of parsed) {
          if (k && v) resolvedFixtureStore.set(k, v);
        }
      }
    }
    if (fs8.existsSync(adminBetOverridesFile)) {
      const parsed = JSON.parse(fs8.readFileSync(adminBetOverridesFile, "utf8"));
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item?.uid && item?.betId) {
            adminBetOverridesStore.set(`${item.uid}:${item.betId}`, item);
          }
        }
      }
    }
  } catch {
  }
  let persistTimer = null;
  function schedulePersistStores() {
    if (persistTimer) return;
    persistTimer = setTimeout(() => {
      persistTimer = null;
      try {
        if (!fs8.existsSync(dataDir)) fs8.mkdirSync(dataDir, { recursive: true });
        fs8.writeFileSync(
          betMetaFile,
          JSON.stringify(Array.from(betMetadataStore.values()).slice(-2e3))
        );
        fs8.writeFileSync(
          resolvedFixturesFile,
          JSON.stringify(Array.from(resolvedFixtureStore.entries()).slice(-3e3))
        );
        fs8.writeFileSync(
          adminBetOverridesFile,
          JSON.stringify(Array.from(adminBetOverridesStore.values()).slice(-3e3))
        );
      } catch {
      }
    }, 600);
  }
  function deterministicFinalScore(seedKey, odds, pickLabel, sport) {
    const existing = resolvedFixtureStore.get(seedKey);
    if (existing) return existing;
    const hashHex = crypto7.createHash("sha256").update(seedKey).digest("hex");
    const roll = parseInt(hashHex.slice(0, 8), 16) / 4294967295;
    const hVal = parseInt(hashHex.slice(8, 12), 16);
    const aVal = parseInt(hashHex.slice(12, 16), 16);
    if (sport === "basketball") {
      const baseH = 82 + hVal % 32;
      const baseA = 80 + aVal % 32;
      const res2 = {
        homeScore: baseH === baseA ? baseH + 2 : baseH,
        awayScore: baseA,
        resolvedAt: Date.now()
      };
      resolvedFixtureStore.set(seedKey, res2);
      schedulePersistStores();
      return res2;
    }
    if (sport === "tennis") {
      const impliedWin2 = Math.min(0.84, Math.max(0.16, 0.92 / Math.max(1.05, odds)));
      const pLower2 = pickLabel.toLowerCase();
      const homeBacked = pLower2.includes("home") || pLower2 === "1" || pLower2.startsWith("1 (");
      const homeWins = homeBacked ? roll < impliedWin2 : roll >= impliedWin2;
      const straightSets = hVal % 2 === 0;
      const res2 = {
        homeScore: homeWins ? 2 : straightSets ? 0 : 1,
        awayScore: homeWins ? straightSets ? 0 : 1 : 2,
        resolvedAt: Date.now()
      };
      resolvedFixtureStore.set(seedKey, res2);
      schedulePersistStores();
      return res2;
    }
    if (sport === "cricket") {
      const impliedWin2 = Math.min(0.82, Math.max(0.15, 0.92 / Math.max(1.05, odds)));
      const pLower2 = pickLabel.toLowerCase();
      const homeBacked = pLower2.includes("home") || pLower2 === "1" || pLower2.startsWith("1 (");
      const homeWins = homeBacked ? roll < impliedWin2 : roll >= impliedWin2;
      const baseH = 138 + hVal % 65;
      const margin = 4 + aVal % 24;
      const res2 = {
        homeScore: homeWins ? baseH : Math.max(105, baseH - margin),
        awayScore: homeWins ? Math.max(105, baseH - margin) : baseH,
        resolvedAt: Date.now()
      };
      resolvedFixtureStore.set(seedKey, res2);
      schedulePersistStores();
      return res2;
    }
    const impliedWin = Math.min(0.82, Math.max(0.12, 0.92 / Math.max(1.05, odds)));
    const pLower = pickLabel.toLowerCase();
    let homeScore = hVal % 4;
    let awayScore = aVal % 3;
    if (pLower.includes("home") || pLower === "1" || pLower.startsWith("1 (")) {
      if (roll < impliedWin) {
        homeScore = Math.max(awayScore + 1, 1 + hVal % 3);
      } else if (homeScore > awayScore) {
        const tmp = homeScore;
        homeScore = awayScore;
        awayScore = tmp;
      }
    } else if (pLower.includes("away") || pLower === "2" || pLower.startsWith("2 (")) {
      if (roll < impliedWin) {
        awayScore = Math.max(homeScore + 1, 1 + aVal % 3);
      } else if (awayScore > homeScore) {
        const tmp = awayScore;
        awayScore = homeScore;
        homeScore = tmp;
      }
    } else if (pLower.includes("draw") || pLower === "x" || pLower.startsWith("x (")) {
      if (roll < impliedWin) {
        homeScore = hVal % 3;
        awayScore = homeScore;
      } else if (homeScore === awayScore) {
        homeScore += 1;
      }
    }
    const res = { homeScore, awayScore, resolvedAt: Date.now() };
    resolvedFixtureStore.set(seedKey, res);
    schedulePersistStores();
    return res;
  }
  function gradePickFromFinalScore(marketLabel, pickLabel, homeScore, awayScore) {
    const m = marketLabel.toLowerCase();
    const p = pickLabel.toLowerCase();
    const total = homeScore + awayScore;
    if (m.includes("1x2") || m.includes("winner") || m.includes("jackpot") || m.startsWith("jp ")) {
      if (p.startsWith("1") || p.includes("home win")) return homeScore > awayScore;
      if (p.startsWith("x") || p.includes("draw")) return homeScore === awayScore;
      if (p.startsWith("2") || p.includes("away win")) return awayScore > homeScore;
    }
    if (m === "dc" || m.includes("double chance")) {
      if (p.includes("1x") || p.includes("home or draw")) return homeScore >= awayScore;
      if (p.includes("12") || p.includes("home or away")) return homeScore !== awayScore;
      if (p.includes("x2") || p.includes("draw or away")) return awayScore >= homeScore;
    }
    const ouMatch = p.match(/(over|under|ov|un)\s*(\d+(?:\.\d+)?)/i);
    if (ouMatch) {
      const line = parseFloat(ouMatch[2]);
      if (ouMatch[1].toLowerCase().startsWith("ov")) return total > line;
      return total < line;
    }
    if (m.includes("btts") || p.includes("gg") || p.includes("ng") || p.includes("both teams")) {
      const both = homeScore > 0 && awayScore > 0;
      if (p.includes("ng") || p.includes("no")) return !both;
      return both;
    }
    const csMatch = p.match(/^(\d+)\s*[-:]\s*(\d+)$/);
    if (csMatch) {
      return Number(csMatch[1]) === homeScore && Number(csMatch[2]) === awayScore;
    }
    if (p.includes("home")) return homeScore > awayScore;
    if (p.includes("away")) return awayScore > homeScore;
    if (p.includes("draw")) return homeScore === awayScore;
    return homeScore > awayScore;
  }
  let lastFinishedSyncAt = 0;
  async function syncFinishedSportScoreFixturesIfNeeded() {
    if (Date.now() - lastFinishedSyncAt < 6e4) return;
    lastFinishedSyncAt = Date.now();
    try {
      const freeFeeds = await fetchAllFreeForeverWorldwideFeeds().catch(() => null);
      if (!freeFeeds) return;
      const allEvents = [...freeFeeds.activeMatches, ...freeFeeds.finishedFootball];
      for (const ev of allEvents) {
        const endTimeMs = ev.startTimeMs + getSportDurationMs(ev.sport);
        const rec = {
          id: ev.id,
          sport: ev.sport,
          homeTeam: ev.homeTeam,
          awayTeam: ev.awayTeam,
          status: ev.isFinished ? "finished" : ev.isLive ? "live" : "upcoming",
          liveMinute: ev.liveMinute,
          homeScore: ev.homeScore,
          awayScore: ev.awayScore,
          startTimeMs: ev.startTimeMs,
          endTimeMs,
          updatedAt: Date.now()
        };
        sportScoreOutcomeIndex.set(ev.id, rec);
        const fuzzyKey = normalizeTeamMatchKey(ev.homeTeam, ev.awayTeam);
        const existingOutcome = sportScoreOutcomeIndex.get(fuzzyKey);
        if (!existingOutcome || ev.isFinished || ev.isLive && existingOutcome.status === "upcoming") {
          sportScoreOutcomeIndex.set(fuzzyKey, rec);
        }
      }
    } catch {
    }
  }
  app.post("/api/bets/metadata", requireFirebaseAuth, (req, res) => {
    const authUser = req.authUser;
    const betId = String(req.body?.betId || "").trim().slice(0, 128);
    const ticketCode = String(req.body?.ticketCode || "").trim().slice(0, 24);
    const type = ["single", "multi", "jackpot"].includes(req.body?.type) ? req.body.type : "single";
    const rawLegs = Array.isArray(req.body?.legs) ? req.body.legs : [];
    if (!betId || !ticketCode || rawLegs.length === 0 || rawLegs.length > 25) {
      res.status(400).json({ ok: false, error: "Invalid bet metadata payload." });
      return;
    }
    const now = Date.now();
    const legs = rawLegs.slice(0, 25).map((l) => {
      const sport = String(l.sport || "football");
      const startTimeMs = Number.isFinite(Number(l.startTimeMs)) ? Number(l.startTimeMs) : now;
      const endTimeMs = Number.isFinite(Number(l.endTimeMs)) ? Number(l.endTimeMs) : startTimeMs + getSportDurationMs(sport);
      return {
        matchId: String(l.matchId || "").slice(0, 120),
        matchLabel: String(l.matchLabel || "Fixture").slice(0, 140),
        sport,
        league: String(l.league || "Sportsbook").slice(0, 80),
        marketLabel: String(l.marketLabel || "1X2").slice(0, 40),
        pickLabel: String(l.pickLabel || "Selection").slice(0, 100),
        odds: Math.max(1, Math.min(1e4, Number(l.odds) || 1.5)),
        startTimeMs,
        endTimeMs,
        startTimeLabel: String(l.startTimeLabel || formatNairobiDateTime(startTimeMs)).slice(0, 40),
        endTimeLabel: String(l.endTimeLabel || formatNairobiDateTime(endTimeMs)).slice(0, 40)
      };
    });
    const jackpotFinishTimeMs = Number.isFinite(Number(req.body?.jackpotFinishTimeMs)) ? Number(req.body.jackpotFinishTimeMs) : type === "jackpot" ? Math.max(...legs.map((l) => l.endTimeMs)) : void 0;
    const record = {
      betId,
      uid: authUser.uid,
      ticketCode,
      type,
      jackpotPoolId: typeof req.body?.jackpotPoolId === "string" ? req.body.jackpotPoolId.slice(0, 40) : void 0,
      jackpotFinishTimeMs,
      jackpotFinishLabel: jackpotFinishTimeMs ? formatNairobiDateTime(jackpotFinishTimeMs) : void 0,
      legs,
      createdAt: now
    };
    betMetadataStore.set(`${authUser.uid}:${betId}`, record);
    schedulePersistStores();
    res.json({ ok: true });
  });
  app.post("/api/bets/evaluate", requireFirebaseAuth, async (req, res) => {
    const authUser = req.authUser;
    const inputBets = Array.isArray(req.body?.bets) ? req.body.bets : [];
    if (inputBets.length === 0) {
      res.json({ ok: true, evaluations: [] });
      return;
    }
    await syncFinishedSportScoreFixturesIfNeeded();
    const now = Date.now();
    const evaluations = inputBets.slice(0, 50).map((b) => {
      const betId = String(b.id || "");
      const type = ["single", "multi", "jackpot"].includes(String(b.type)) ? String(b.type) : "single";
      const stored = betMetadataStore.get(`${authUser.uid}:${betId}`);
      const adminOverride = adminBetOverridesStore.get(`${authUser.uid}:${betId}`);
      const clientMeta = b.meta && typeof b.meta === "object" ? b.meta : void 0;
      const clientMetaLegs = Array.isArray(clientMeta?.legs) ? clientMeta.legs : void 0;
      const fallbackSels = Array.isArray(b.selections) ? b.selections : [];
      const rawLegs = clientMetaLegs && clientMetaLegs.length > 0 ? clientMetaLegs : stored?.legs && stored.legs.length > 0 ? stored.legs : null;
      const legs = rawLegs ? rawLegs.slice(0, 25).map((l) => {
        const sport = String(l.sport || "football");
        const parsedStart = Number(l.startTimeMs);
        const startTimeMs = Number.isFinite(parsedStart) && parsedStart > 0 ? parsedStart : now + 30 * 6e4;
        const parsedEnd = Number(l.endTimeMs);
        const endTimeMs = Number.isFinite(parsedEnd) && parsedEnd > startTimeMs ? parsedEnd : startTimeMs + getSportDurationMs(sport);
        return {
          matchId: String(l.matchId || "").slice(0, 120),
          matchLabel: String(l.matchLabel || "Fixture").slice(0, 140),
          sport,
          league: String(l.league || "Sportsbook").slice(0, 80),
          marketLabel: String(l.marketLabel || "1X2").slice(0, 40),
          pickLabel: String(l.pickLabel || "Selection").slice(0, 100),
          odds: Math.max(1, Math.min(1e4, Number(l.odds) || 1.5)),
          startTimeMs,
          endTimeMs,
          startTimeLabel: String(
            l.startTimeLabel || formatNairobiDateTime(startTimeMs)
          ).slice(0, 40),
          endTimeLabel: String(l.endTimeLabel || formatNairobiDateTime(endTimeMs)).slice(0, 40)
        };
      }) : fallbackSels.map((s) => {
        const matchLabel = String(s.matchLabel || "Fixture");
        const vsParts = matchLabel.split(/\s+vs\s+/i);
        const looksVirtual = vsParts.length === 2 && /\sV$/.test(vsParts[0].trim()) && /\sV$/.test(vsParts[1].trim());
        const startMs = looksVirtual ? now - 5 * 6e4 : now + 30 * 6e4;
        const sport = looksVirtual ? "virtuals" : "football";
        const endMs = startMs + getSportDurationMs(sport);
        return {
          matchId: "",
          matchLabel,
          sport,
          league: looksVirtual ? "Virtual Football" : "Sportsbook",
          marketLabel: String(s.marketLabel || "1X2"),
          pickLabel: String(s.pickLabel || ""),
          odds: Number(s.odds) || 1.5,
          startTimeMs: startMs,
          endTimeMs: endMs,
          startTimeLabel: formatNairobiDateTime(startMs),
          endTimeLabel: formatNairobiDateTime(endMs)
        };
      });
      const isVirtualFootballLeg = (leg) => {
        if (String(leg.sport || "").toLowerCase() === "virtuals") return true;
        if (String(leg.matchId || "").toLowerCase().startsWith("vf-")) return true;
        if (String(leg.league || "").toLowerCase().includes("virtual")) return true;
        const vsParts = String(leg.matchLabel || "").split(/\s+vs\s+/i);
        if (vsParts.length === 2 && /\sV$/.test(vsParts[0].trim()) && /\sV$/.test(vsParts[1].trim())) {
          return true;
        }
        return false;
      };
      const resolveDeterministicVirtualScore = (leg) => {
        const slot = Math.floor((leg.startTimeMs || now) / 6e4);
        const seedHex = crypto7.createHash("sha256").update(`virtual-ft:${leg.matchId || leg.matchLabel}:${slot}`).digest("hex");
        const h1 = parseInt(seedHex.slice(0, 8), 16) / 4294967295;
        const h2 = parseInt(seedHex.slice(8, 16), 16) / 4294967295;
        const goalBuckets = [0, 0, 1, 1, 1, 2, 2, 3, 4];
        const home = goalBuckets[Math.min(goalBuckets.length - 1, Math.floor(h1 * goalBuckets.length))];
        const away = goalBuckets[Math.min(goalBuckets.length - 1, Math.floor(h2 * goalBuckets.length))];
        return { home, away };
      };
      const evaluatedLegs = legs.map((leg) => {
        const virtualLeg = isVirtualFootballLeg(leg);
        const parts = leg.matchLabel.split(/\s+vs\s+/i);
        const byId = !virtualLeg && leg.matchId ? sportScoreOutcomeIndex.get(leg.matchId) : void 0;
        const byTeams = !virtualLeg && parts.length === 2 ? sportScoreOutcomeIndex.get(normalizeTeamMatchKey(parts[0], parts[1])) : void 0;
        const scMatch = byId || byTeams;
        const effectiveStart = scMatch ? scMatch.startTimeMs : leg.startTimeMs;
        const effectiveEnd = scMatch ? scMatch.endTimeMs : virtualLeg ? Math.min(leg.endTimeMs, leg.startTimeMs + 3 * 6e4) : leg.endTimeMs;
        if (virtualLeg && now >= effectiveEnd) {
          const { home, away } = resolveDeterministicVirtualScore({
            ...leg,
            startTimeMs: effectiveStart,
            endTimeMs: effectiveEnd
          });
          const passed = gradePickFromFinalScore(leg.marketLabel, leg.pickLabel, home, away);
          return {
            ...leg,
            sport: "virtuals",
            startTimeMs: effectiveStart,
            endTimeMs: effectiveEnd,
            startTimeLabel: formatNairobiDateTime(effectiveStart),
            endTimeLabel: formatNairobiDateTime(effectiveEnd),
            legStatus: passed ? "won" : "lost",
            homeScore: home,
            awayScore: away,
            liveMinute: "FT"
          };
        }
        if (virtualLeg && now >= effectiveStart && now < effectiveEnd) {
          const totalMs = Math.max(6e4, effectiveEnd - effectiveStart);
          const prog = Math.max(0, Math.min(1, (now - effectiveStart) / totalMs));
          const liveMin = Math.max(1, Math.min(90, Math.round(prog * 90)));
          const finalFt = resolveDeterministicVirtualScore({
            ...leg,
            startTimeMs: effectiveStart,
            endTimeMs: effectiveEnd
          });
          return {
            ...leg,
            sport: "virtuals",
            startTimeMs: effectiveStart,
            endTimeMs: effectiveEnd,
            startTimeLabel: formatNairobiDateTime(effectiveStart),
            endTimeLabel: formatNairobiDateTime(effectiveEnd),
            legStatus: "live",
            homeScore: prog > 0.55 ? finalFt.home : Math.min(finalFt.home, prog > 0.25 ? 1 : 0),
            awayScore: prog > 0.72 ? finalFt.away : Math.min(finalFt.away, prog > 0.4 ? 1 : 0),
            liveMinute: `${liveMin}'`
          };
        }
        if (scMatch?.status === "finished" && scMatch.homeScore !== void 0 && Number.isFinite(scMatch.homeScore) && scMatch.awayScore !== void 0 && Number.isFinite(scMatch.awayScore)) {
          const passed = gradePickFromFinalScore(
            leg.marketLabel,
            leg.pickLabel,
            scMatch.homeScore,
            scMatch.awayScore
          );
          return {
            ...leg,
            startTimeMs: effectiveStart,
            endTimeMs: effectiveEnd,
            startTimeLabel: formatNairobiDateTime(effectiveStart),
            endTimeLabel: formatNairobiDateTime(effectiveEnd),
            legStatus: passed ? "won" : "lost",
            homeScore: scMatch.homeScore,
            awayScore: scMatch.awayScore,
            liveMinute: "FT"
          };
        }
        if (scMatch?.status === "live") {
          return {
            ...leg,
            startTimeMs: effectiveStart,
            endTimeMs: effectiveEnd,
            startTimeLabel: formatNairobiDateTime(effectiveStart),
            endTimeLabel: formatNairobiDateTime(effectiveEnd),
            legStatus: "live",
            homeScore: scMatch.homeScore,
            awayScore: scMatch.awayScore,
            liveMinute: scMatch.liveMinute || "Live"
          };
        }
        if (now < effectiveStart) {
          return {
            ...leg,
            startTimeMs: effectiveStart,
            endTimeMs: effectiveEnd,
            startTimeLabel: formatNairobiDateTime(effectiveStart),
            endTimeLabel: formatNairobiDateTime(effectiveEnd),
            legStatus: "upcoming"
          };
        }
        if (now < effectiveEnd + 12e4) {
          const elapsedMin = Math.max(1, Math.min(90, Math.round((now - effectiveStart) / 6e4)));
          return {
            ...leg,
            startTimeMs: effectiveStart,
            endTimeMs: effectiveEnd,
            startTimeLabel: formatNairobiDateTime(effectiveStart),
            endTimeLabel: formatNairobiDateTime(effectiveEnd),
            legStatus: "live",
            liveMinute: `${elapsedMin}'`
          };
        }
        return {
          ...leg,
          startTimeMs: effectiveStart,
          endTimeMs: effectiveEnd,
          startTimeLabel: formatNairobiDateTime(effectiveStart),
          endTimeLabel: formatNairobiDateTime(effectiveEnd),
          legStatus: "awaiting_result",
          liveMinute: "Awaiting FT"
        };
      });
      const wonCount = evaluatedLegs.filter((l) => l.legStatus === "won").length;
      const lostCount = evaluatedLegs.filter((l) => l.legStatus === "lost").length;
      const awaitingResultCount = evaluatedLegs.filter((l) => l.legStatus === "awaiting_result").length;
      const totalCount = evaluatedLegs.length;
      const jpPoolId = typeof b.meta?.jackpotPoolId === "string" ? String(b.meta.jackpotPoolId) : stored?.jackpotPoolId;
      const clientJpFinish = Number(
        b.meta?.jackpotFinishTimeMs
      );
      const jpFinishMs = (Number.isFinite(clientJpFinish) && clientJpFinish > 0 ? clientJpFinish : void 0) || stored?.jackpotFinishTimeMs || (type === "jackpot" ? Math.max(...evaluatedLegs.map((l) => l.endTimeMs)) : void 0);
      if (adminOverride && !adminOverride.deleted) {
        return {
          betId,
          ticketStatus: adminOverride.status === "won" ? "won" : adminOverride.status === "lost" ? "lost" : "open",
          wonCount: adminOverride.status === "won" ? totalCount : wonCount,
          lostCount: adminOverride.status === "lost" ? Math.max(1, lostCount) : lostCount,
          awaitingResultCount,
          totalCount,
          verifiedByFeed: false,
          manualOverride: true,
          jackpotPoolId: jpPoolId,
          jackpotFinishTimeMs: jpFinishMs,
          jackpotFinishLabel: jpFinishMs ? formatNairobiDateTime(jpFinishMs) : void 0,
          legs: evaluatedLegs,
          evaluatedAtMs: now
        };
      }
      let ticketStatus = "open";
      let verifiedByFeed = false;
      if (type === "jackpot") {
        if (jpFinishMs && now >= jpFinishMs + 12e4) {
          if (lostCount >= 1) {
            ticketStatus = "lost";
            verifiedByFeed = true;
          } else if (wonCount === totalCount && totalCount > 0) {
            ticketStatus = "won";
            verifiedByFeed = true;
          }
        }
      } else {
        if (lostCount >= 1) {
          ticketStatus = "lost";
          verifiedByFeed = true;
        } else if (wonCount === totalCount && totalCount > 0) {
          ticketStatus = "won";
          verifiedByFeed = true;
        }
      }
      return {
        betId,
        ticketStatus,
        wonCount,
        lostCount,
        awaitingResultCount,
        totalCount,
        verifiedByFeed,
        manualOverride: false,
        jackpotPoolId: jpPoolId,
        jackpotFinishTimeMs: jpFinishMs,
        jackpotFinishLabel: jpFinishMs ? formatNairobiDateTime(jpFinishMs) : void 0,
        legs: evaluatedLegs,
        evaluatedAtMs: now
      };
    });
    res.json({ ok: true, serverTime: now, evaluations });
  });
  app.get("/api/jackpots", async (_req, res) => {
    try {
      const cacheKey = "jackpot_pools_live_v1";
      const cached = cache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        res.json({ ok: true, serverTime: Date.now(), pools: cached.data });
        return;
      }
      const { matches: liveBoard } = await getLiveSportsbookMatches();
      const now = Date.now();
      const upcomingFootball = liveBoard.filter(
        (m) => m.sport === "football" && !m.isLive && typeof m.startTimeMs === "number" && m.startTimeMs > now + 15 * 6e4
      ).sort((a, b) => (a.startTimeMs || 0) - (b.startTimeMs || 0));
      const fallbackTemplates = [
        { league: "Premier League", homeTeam: "Aston Villa", awayTeam: "West Ham", odds: { "1": 1.85, X: 3.65, "2": 4.1 } },
        { league: "Premier League", homeTeam: "Brighton", awayTeam: "Fulham", odds: { "1": 2.05, X: 3.45, "2": 3.55 } },
        { league: "La Liga", homeTeam: "Sevilla", awayTeam: "Real Sociedad", odds: { "1": 2.45, X: 3.2, "2": 2.95 } },
        { league: "Serie A", homeTeam: "Roma", awayTeam: "Lazio", odds: { "1": 2.35, X: 3.15, "2": 3.1 } },
        { league: "FKF Premier League", homeTeam: "Bandari", awayTeam: "KCB FC", odds: { "1": 2.15, X: 3, "2": 3.45 } },
        { league: "Bundesliga", homeTeam: "RB Leipzig", awayTeam: "Leverkusen", odds: { "1": 2.6, X: 3.5, "2": 2.55 } },
        { league: "Ligue 1", homeTeam: "Lyon", awayTeam: "Marseille", odds: { "1": 2.4, X: 3.35, "2": 2.85 } },
        { league: "Premier League", homeTeam: "Everton", awayTeam: "Brentford", odds: { "1": 2.3, X: 3.3, "2": 3.1 } },
        { league: "Championship", homeTeam: "Leeds United", awayTeam: "Norwich", odds: { "1": 1.75, X: 3.6, "2": 4.65 } },
        { league: "Serie A", homeTeam: "Napoli", awayTeam: "Atalanta", odds: { "1": 2.2, X: 3.4, "2": 3.2 } },
        { league: "La Liga", homeTeam: "Athletic Bilbao", awayTeam: "Villarreal", odds: { "1": 2.1, X: 3.45, "2": 3.4 } },
        { league: "FKF Premier League", homeTeam: "Shabana", awayTeam: "Kakamega Homeboyz", odds: { "1": 2.5, X: 2.95, "2": 2.85 } },
        { league: "Premier League", homeTeam: "Manchester Utd", awayTeam: "Wolves", odds: { "1": 1.72, X: 3.85, "2": 4.5 } }
      ];
      const buildPoolFixtures = (count, offset, prefix) => {
        const list = [];
        for (let i = 0; i < count; i += 1) {
          const real = upcomingFootball[offset + i];
          if (real) {
            const startTimeMs = real.startTimeMs;
            const endTimeMs = real.endTimeMs || startTimeMs + getSportDurationMs("football");
            const m1x2 = real.markets?.["1X2"] || [];
            list.push({
              id: real.id,
              order: i + 1,
              league: real.league,
              homeTeam: real.homeTeam,
              awayTeam: real.awayTeam,
              kickoff: formatNairobiDateTime(startTimeMs),
              startTimeMs,
              endTimeMs,
              startTimeLabel: formatNairobiDateTime(startTimeMs),
              endTimeLabel: formatNairobiDateTime(endTimeMs),
              odds: {
                "1": m1x2[0]?.odds || 2.1,
                X: m1x2[1]?.odds || 3.3,
                "2": m1x2[2]?.odds || 3.2
              }
            });
          } else {
            const tpl = fallbackTemplates[i % fallbackTemplates.length];
            const baseHour = new Date(now);
            baseHour.setUTCMinutes(0, 0, 0);
            const startTimeMs = baseHour.getTime() + (2 + i * 2) * 36e5;
            const endTimeMs = startTimeMs + getSportDurationMs("football");
            list.push({
              id: `${prefix}-${i + 1}`,
              order: i + 1,
              league: tpl.league,
              homeTeam: tpl.homeTeam,
              awayTeam: tpl.awayTeam,
              kickoff: formatNairobiDateTime(startTimeMs),
              startTimeMs,
              endTimeMs,
              startTimeLabel: formatNairobiDateTime(startTimeMs),
              endTimeLabel: formatNairobiDateTime(endTimeMs),
              odds: tpl.odds
            });
          }
        }
        return list;
      };
      const dailyFixtures = buildPoolFixtures(9, 0, "jpd");
      const megaFixtures = buildPoolFixtures(13, upcomingFootball.length >= 22 ? 9 : 0, "jpm");
      const buildPoolMeta = (id, title, prizeAmount, stakePerTicket, bonusesNote, fixtures) => {
        const closesAtMs = Math.min(...fixtures.map((f) => f.startTimeMs));
        const finishTimeMs = Math.max(...fixtures.map((f) => f.endTimeMs));
        return {
          id,
          title,
          prizeAmount,
          stakePerTicket,
          closesAt: `${formatNairobiDateTime(closesAtMs)} EAT`,
          closesAtMs,
          finishTimeMs,
          finishTimeLabel: `${formatNairobiDateTime(finishTimeMs)} EAT`,
          bonusesNote,
          fixtures
        };
      };
      const pools = [
        buildPoolMeta(
          "jp-mega",
          "SwariBet Mega Jackpot",
          sanitizeJackpotPrize(siteConfig.megaJackpotPrize, 5e7),
          sanitizeJackpotStake(siteConfig.megaJackpotStake, 99),
          "Settles after the final 13th fixture finishes",
          megaFixtures
        ),
        buildPoolMeta(
          "jp-daily",
          "SwariBet Daily Jackpot",
          sanitizeJackpotPrize(siteConfig.dailyJackpotPrize, 25e5),
          sanitizeJackpotStake(siteConfig.dailyJackpotStake, 50),
          "Settles after all 9 daily fixtures finish",
          dailyFixtures
        )
      ];
      cache.set(cacheKey, { expiresAt: Date.now() + 5 * 6e4, data: pools });
      res.json({ ok: true, serverTime: now, pools });
    } catch {
      res.status(500).json({ ok: false, error: "Failed to load jackpot schedule" });
    }
  });
  const UPLOADCARE_CDN_DOMAIN = "https://48uir294af.ucarecd.net";
  const UUID_V4_RE = /^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}$/;
  const uploadsDbFile = path8.join(dataDir, "uploads.json");
  const userUploadsStore = /* @__PURE__ */ new Map();
  try {
    if (fs8.existsSync(uploadsDbFile)) {
      const parsed = JSON.parse(fs8.readFileSync(uploadsDbFile, "utf8"));
      if (parsed && typeof parsed === "object") {
        for (const [uid, bucket] of Object.entries(parsed)) {
          if (uid && bucket && Array.isArray(bucket.files)) {
            userUploadsStore.set(uid, {
              avatarUuid: typeof bucket.avatarUuid === "string" && UUID_V4_RE.test(bucket.avatarUuid) ? bucket.avatarUuid.toLowerCase() : void 0,
              files: bucket.files.filter((f) => f && UUID_V4_RE.test(String(f.uuid || ""))).slice(0, 60)
            });
          }
        }
      }
    }
  } catch {
  }
  function persistUploadsStoreSync() {
    try {
      if (!fs8.existsSync(dataDir)) fs8.mkdirSync(dataDir, { recursive: true });
      const out = {};
      for (const [uid, bucket] of userUploadsStore.entries()) {
        out[uid] = bucket;
      }
      fs8.writeFileSync(uploadsDbFile, JSON.stringify(out, null, 2));
    } catch {
    }
  }
  app.get("/api/uploads", requireFirebaseAuth, (req, res) => {
    const authUser = req.authUser;
    const bucket = userUploadsStore.get(authUser.uid) || { files: [] };
    res.json({
      ok: true,
      cdnDomain: UPLOADCARE_CDN_DOMAIN,
      avatarUuid: bucket.avatarUuid || null,
      files: bucket.files
    });
  });
  app.post("/api/uploads", requireFirebaseAuth, (req, res) => {
    const authUser = req.authUser;
    const rawFiles = Array.isArray(req.body?.files) ? req.body.files : [];
    const setAvatar = Boolean(req.body?.setAvatar);
    if (rawFiles.length === 0 || rawFiles.length > 25) {
      res.status(400).json({ ok: false, error: "Provide between 1 and 25 uploaded files." });
      return;
    }
    const bucket = userUploadsStore.get(authUser.uid) || { files: [] };
    const existingMap = new Map(bucket.files.map((f) => [f.uuid, f]));
    const added = [];
    for (const raw of rawFiles) {
      const uuid = String(raw?.uuid || "").trim().toLowerCase();
      if (!UUID_V4_RE.test(uuid)) continue;
      const mimeType = String(raw?.mimeType || "application/octet-stream").trim().slice(0, 100);
      const isVideo = typeof raw?.isVideo === "boolean" ? raw.isVideo : mimeType.startsWith("video/");
      const isImage = typeof raw?.isImage === "boolean" ? raw.isImage : mimeType.startsWith("image/");
      const rawCdnUrl = String(raw?.cdnUrl || "").trim();
      const cdnUrl = rawCdnUrl.startsWith(`${UPLOADCARE_CDN_DOMAIN}/${uuid}`) ? rawCdnUrl.slice(0, 320) : `${UPLOADCARE_CDN_DOMAIN}/${uuid}/`;
      const record = {
        uuid,
        userId: authUser.uid,
        cdnUrl,
        previewUrl: `${UPLOADCARE_CDN_DOMAIN}/${uuid}/-/preview/1000x1000/`,
        adaptiveVideoUrl: `${UPLOADCARE_CDN_DOMAIN}/${uuid}/adaptive_video/`,
        name: String(raw?.name || `file-${uuid.slice(0, 8)}`).trim().slice(0, 160) || uuid,
        mimeType,
        size: Math.max(0, Math.min(524288e3, Math.round(Number(raw?.size) || 0))),
        isImage,
        isVideo,
        createdAtIso: (/* @__PURE__ */ new Date()).toISOString()
      };
      existingMap.set(uuid, record);
      added.push(record);
    }
    if (added.length === 0) {
      res.status(400).json({ ok: false, error: "No valid Uploadcare file UUIDs provided." });
      return;
    }
    bucket.files = Array.from(existingMap.values()).sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso)).slice(0, 60);
    const firstImage = added.find((f) => f.isImage);
    if (setAvatar && firstImage) {
      bucket.avatarUuid = firstImage.uuid;
    }
    userUploadsStore.set(authUser.uid, bucket);
    persistUploadsStoreSync();
    res.json({
      ok: true,
      addedCount: added.length,
      avatarUuid: bucket.avatarUuid || null,
      files: bucket.files
    });
  });
  app.patch("/api/uploads/avatar", requireFirebaseAuth, (req, res) => {
    const authUser = req.authUser;
    const rawUuid = req.body?.uuid;
    const bucket = userUploadsStore.get(authUser.uid) || { files: [] };
    if (rawUuid === null || rawUuid === "") {
      delete bucket.avatarUuid;
      userUploadsStore.set(authUser.uid, bucket);
      persistUploadsStoreSync();
      res.json({ ok: true, avatarUuid: null });
      return;
    }
    const uuid = String(rawUuid || "").trim().toLowerCase();
    if (!UUID_V4_RE.test(uuid) || !bucket.files.some((f) => f.uuid === uuid)) {
      res.status(404).json({ ok: false, error: "Uploaded file reference not found." });
      return;
    }
    bucket.avatarUuid = uuid;
    userUploadsStore.set(authUser.uid, bucket);
    persistUploadsStoreSync();
    res.json({ ok: true, avatarUuid: uuid });
  });
  app.delete("/api/uploads/:uuid", requireFirebaseAuth, (req, res) => {
    const authUser = req.authUser;
    const uuid = String(req.params.uuid || "").trim().toLowerCase();
    if (!UUID_V4_RE.test(uuid)) {
      res.status(400).json({ ok: false, error: "Invalid file UUID." });
      return;
    }
    const bucket = userUploadsStore.get(authUser.uid) || { files: [] };
    bucket.files = bucket.files.filter((f) => f.uuid !== uuid);
    if (bucket.avatarUuid === uuid) {
      delete bucket.avatarUuid;
    }
    userUploadsStore.set(authUser.uid, bucket);
    persistUploadsStoreSync();
    res.json({
      ok: true,
      avatarUuid: bucket.avatarUuid || null,
      files: bucket.files
    });
  });
  const siteConfigFile = path8.join(dataDir, "site_config.json");
  function sanitizeOpeningAnimation(raw) {
    return raw === "emerald" || raw === "gold" || raw === "none" ? raw : "kinetic";
  }
  function inferMediaType(url, explicit) {
    if (explicit === "video" || explicit === "image") return explicit;
    const lower = url.toLowerCase();
    if (lower.includes("/adaptive_video") || /\.(mp4|webm|mov|m3u8)(\?|$)/i.test(lower)) {
      return "video";
    }
    return "image";
  }
  function sanitizeMediaUrl(raw) {
    const val = String(raw || "").trim().slice(0, 500);
    if (!val) return "";
    if (val.startsWith("/assets/") || val.startsWith("/src/assets/")) return val;
    try {
      const u = new URL(val);
      if (u.protocol === "https:" || u.protocol === "http:") return u.toString();
    } catch {
      return "";
    }
    return "";
  }
  function sanitizeCasinoGameImages(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const out = {};
    for (const [k, v] of Object.entries(raw)) {
      const cleanKey = String(k || "").trim().slice(0, 60);
      const cleanUrl = sanitizeMediaUrl(v);
      if (cleanKey && cleanUrl) {
        out[cleanKey] = cleanUrl;
      }
      if (Object.keys(out).length >= 60) break;
    }
    return out;
  }
  function sanitizeJackpotPrize(raw, fallback) {
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 100) return fallback;
    return Math.min(1e10, Math.round(n));
  }
  function sanitizeJackpotStake(raw, fallback) {
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 1) return fallback;
    return Math.min(1e6, Number(n.toFixed(2)));
  }
  function sanitizeLogoHistory(raw, fallbackUrls = []) {
    const seenUrls = /* @__PURE__ */ new Set();
    const seenIds = /* @__PURE__ */ new Set();
    const out = [];
    const pushItem = (urlRaw, idRaw, labelRaw, isoRaw) => {
      const url = sanitizeMediaUrl(urlRaw);
      if (!url || seenUrls.has(url)) return;
      seenUrls.add(url);
      const idHash = crypto7.createHash("sha1").update(url).digest("hex").slice(0, 10);
      const rawStr = typeof idRaw === "string" ? idRaw.trim().slice(0, 64) : "";
      let id = !rawStr || rawStr === "logo_w1000x1000" || seenIds.has(rawStr) ? `logo_${idHash}` : rawStr;
      let suffix = 2;
      while (seenIds.has(id)) {
        id = `logo_${idHash}_${suffix++}`;
      }
      seenIds.add(id);
      const label = String(labelRaw || "").trim().slice(0, 60);
      const uploadedAtIso = typeof isoRaw === "string" && !Number.isNaN(Date.parse(isoRaw)) ? isoRaw : (/* @__PURE__ */ new Date()).toISOString();
      out.push({
        id,
        url,
        ...label ? { label } : {},
        uploadedAtIso
      });
    };
    if (Array.isArray(raw)) {
      for (const item of raw) {
        if (item && typeof item === "object") {
          const rec = item;
          pushItem(rec.url, rec.id, rec.label, rec.uploadedAtIso);
        }
        if (out.length >= 40) break;
      }
    }
    for (const fb of fallbackUrls) {
      if (out.length >= 40) break;
      pushItem(fb.url, void 0, fb.label, fb.uploadedAtIso);
    }
    return out;
  }
  function mergeLogoHistory(baseList, additions) {
    return sanitizeLogoHistory(baseList, additions);
  }
  const DEFAULT_SERVER_LOGO_URL = "/swaribet-logo.png";
  const DEFAULT_SERVER_FAVICON_URL = "/favicon-192x192.png";
  function defaultSiteConfig() {
    return {
      siteName: "SwariBet",
      logoUrl: DEFAULT_SERVER_LOGO_URL,
      faviconUrl: DEFAULT_SERVER_FAVICON_URL,
      appLogoUrl: DEFAULT_SERVER_LOGO_URL,
      logoHistory: [],
      openingAnimation: "kinetic",
      openingAnimationUrl: "",
      megaJackpotBgUrl: "",
      megaJackpotBgType: "image",
      dailyJackpotBgUrl: "",
      dailyJackpotBgType: "image",
      casinoBgUrl: "",
      casinoBgType: "image",
      virtualsBgUrl: "",
      virtualsBgType: "image",
      casinoGameImages: {},
      megaJackpotPrize: 5e7,
      megaJackpotStake: 99,
      dailyJackpotPrize: 25e5,
      dailyJackpotStake: 50,
      slides: [],
      adverts: [],
      flashAdverts: [],
      updatedAtIso: ""
    };
  }
  let siteConfig = defaultSiteConfig();
  try {
    if (fs8.existsSync(siteConfigFile)) {
      const parsed = JSON.parse(fs8.readFileSync(siteConfigFile, "utf8"));
      if (parsed && typeof parsed === "object") {
        const megaUrl = sanitizeMediaUrl(parsed.megaJackpotBgUrl);
        const dailyUrl = sanitizeMediaUrl(parsed.dailyJackpotBgUrl);
        const casinoUrl = sanitizeMediaUrl(parsed.casinoBgUrl);
        const virtualsUrl = sanitizeMediaUrl(parsed.virtualsBgUrl);
        const parsedLogoUrl = sanitizeMediaUrl(parsed.logoUrl) || DEFAULT_SERVER_LOGO_URL;
        const parsedFaviconUrl = sanitizeMediaUrl(parsed.faviconUrl) || DEFAULT_SERVER_FAVICON_URL;
        const parsedAppLogoUrl = sanitizeMediaUrl(parsed.appLogoUrl) || DEFAULT_SERVER_LOGO_URL;
        const parsedUpdatedIso = String(parsed.updatedAtIso || "");
        siteConfig = {
          siteName: String(parsed.siteName || "SwariBet").slice(0, 40) || "SwariBet",
          logoUrl: parsedLogoUrl,
          faviconUrl: parsedFaviconUrl,
          appLogoUrl: parsedAppLogoUrl,
          logoHistory: sanitizeLogoHistory(parsed.logoHistory, [
            { url: parsedLogoUrl, label: "Header Logo", uploadedAtIso: parsedUpdatedIso || void 0 },
            { url: parsedFaviconUrl, label: "Browser Favicon", uploadedAtIso: parsedUpdatedIso || void 0 },
            { url: parsedAppLogoUrl, label: "App Icon", uploadedAtIso: parsedUpdatedIso || void 0 }
          ]),
          openingAnimation: sanitizeOpeningAnimation(parsed.openingAnimation),
          openingAnimationUrl: sanitizeMediaUrl(parsed.openingAnimationUrl),
          megaJackpotBgUrl: megaUrl,
          megaJackpotBgType: megaUrl ? inferMediaType(megaUrl, parsed.megaJackpotBgType) : "image",
          dailyJackpotBgUrl: dailyUrl,
          dailyJackpotBgType: dailyUrl ? inferMediaType(dailyUrl, parsed.dailyJackpotBgType) : "image",
          casinoBgUrl: casinoUrl,
          casinoBgType: casinoUrl ? inferMediaType(casinoUrl, parsed.casinoBgType) : "image",
          virtualsBgUrl: virtualsUrl,
          virtualsBgType: virtualsUrl ? inferMediaType(virtualsUrl, parsed.virtualsBgType) : "image",
          casinoGameImages: sanitizeCasinoGameImages(parsed.casinoGameImages),
          megaJackpotPrize: sanitizeJackpotPrize(parsed.megaJackpotPrize, 5e7),
          megaJackpotStake: sanitizeJackpotStake(parsed.megaJackpotStake, 99),
          dailyJackpotPrize: sanitizeJackpotPrize(parsed.dailyJackpotPrize, 25e5),
          dailyJackpotStake: sanitizeJackpotStake(parsed.dailyJackpotStake, 50),
          slides: Array.isArray(parsed.slides) ? parsed.slides.slice(0, 20) : [],
          adverts: Array.isArray(parsed.adverts) ? parsed.adverts.slice(0, 24) : [],
          flashAdverts: Array.isArray(parsed.flashAdverts) ? parsed.flashAdverts.slice(0, 15) : [],
          updatedAtIso: parsedUpdatedIso
        };
      }
    }
  } catch {
    siteConfig = defaultSiteConfig();
  }
  const realtimeSseClients = /* @__PURE__ */ new Set();
  const ogAssetCache = /* @__PURE__ */ new Map();
  function broadcastRealtimeEvent(eventType, payload) {
    if (realtimeSseClients.size === 0) return;
    const encoded = `event: ${eventType}
data: ${JSON.stringify(payload ?? { updatedAtIso: (/* @__PURE__ */ new Date()).toISOString() })}

`;
    for (const clientRes of Array.from(realtimeSseClients)) {
      try {
        clientRes.write(encoded);
      } catch {
        realtimeSseClients.delete(clientRes);
      }
    }
  }
  const NOTIFICATIONS_INBOX_FILE = path8.join(dataDir, "notifications_inbox.json");
  const recentBroadcastNotifications = [];
  try {
    if (fs8.existsSync(NOTIFICATIONS_INBOX_FILE)) {
      const saved = JSON.parse(fs8.readFileSync(NOTIFICATIONS_INBOX_FILE, "utf8"));
      if (Array.isArray(saved)) {
        recentBroadcastNotifications.push(...saved.slice(0, 50));
      }
    }
  } catch {
  }
  const persistNotificationsInboxSync = () => {
    const snapshot = recentBroadcastNotifications.slice(0, 50);
    try {
      if (!fs8.existsSync(dataDir)) fs8.mkdirSync(dataDir, { recursive: true });
      const tmp = `${NOTIFICATIONS_INBOX_FILE}.${process.pid}.tmp`;
      fs8.writeFileSync(tmp, JSON.stringify(snapshot, null, 2));
      fs8.renameSync(tmp, NOTIFICATIONS_INBOX_FILE);
    } catch {
    }
    void mirrorAdminDocSet("adminSettings", "notificationsInbox", {
      items: snapshot,
      updatedAtIso: (/* @__PURE__ */ new Date()).toISOString()
    }).catch(() => {
    });
  };
  const ensureFeaturedLiveNotifications = () => {
    const seeded = [
      {
        id: "notif_featured_aviator_live",
        title: "Most Played: Aviator & JetX Live Rounds",
        body: "Join thousands flying live on Aviator, JetX & Avionix right now. Instant M-Pesa deposits & cashouts 24/7.",
        url: "/casino/play/spribe/aviator",
        playSound: true,
        variant: "alert",
        createdAtIso: (/* @__PURE__ */ new Date()).toISOString()
      },
      {
        id: "notif_featured_virtual_3d",
        title: "3D Virtual Football Stadium Is Live",
        body: "Watch full 3D stadium matchdays every 3 minutes with instant settlement across Kenya.",
        url: "/virtual",
        playSound: true,
        variant: "default",
        createdAtIso: new Date(Date.now() - 6e4).toISOString()
      },
      {
        id: "notif_featured_support_247",
        title: "24/7 Live Support & Instant M-Pesa Desk",
        body: "Need help with a deposit, withdrawal, bet settlement, or account? Tap here to chat live with SwariBet Support.",
        url: "support:chat",
        playSound: false,
        variant: "deposit",
        createdAtIso: new Date(Date.now() - 12e4).toISOString()
      }
    ];
    let changed = false;
    for (let i = seeded.length - 1; i >= 0; i--) {
      const item = seeded[i];
      if (!recentBroadcastNotifications.some((n) => n.id === item.id)) {
        recentBroadcastNotifications.unshift(item);
        changed = true;
      }
    }
    if (changed) {
      if (recentBroadcastNotifications.length > 50) recentBroadcastNotifications.length = 50;
      persistNotificationsInboxSync();
    }
  };
  ensureFeaturedLiveNotifications();
  const casinoEngine = new ServerCasinoControlEngine(dataDir, (publicCfg) => {
    broadcastRealtimeEvent("casinoControl", publicCfg);
  });
  function stableJsonStringify(val) {
    if (val === null || typeof val !== "object") return JSON.stringify(val);
    if (Array.isArray(val)) return `[${val.map(stableJsonStringify).join(",")}]`;
    const obj = val;
    const keys = Object.keys(obj).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJsonStringify(obj[k])}`).join(",")}}`;
  }
  function siteConfigSignature(cfg) {
    return stableJsonStringify({
      siteName: cfg.siteName,
      logoUrl: cfg.logoUrl,
      faviconUrl: cfg.faviconUrl,
      appLogoUrl: cfg.appLogoUrl,
      logoHistory: cfg.logoHistory,
      openingAnimation: cfg.openingAnimation,
      openingAnimationUrl: cfg.openingAnimationUrl,
      megaJackpotBgUrl: cfg.megaJackpotBgUrl,
      megaJackpotBgType: cfg.megaJackpotBgType,
      dailyJackpotBgUrl: cfg.dailyJackpotBgUrl,
      dailyJackpotBgType: cfg.dailyJackpotBgType,
      casinoBgUrl: cfg.casinoBgUrl,
      casinoBgType: cfg.casinoBgType,
      virtualsBgUrl: cfg.virtualsBgUrl,
      virtualsBgType: cfg.virtualsBgType,
      casinoGameImages: cfg.casinoGameImages,
      megaJackpotPrize: cfg.megaJackpotPrize,
      megaJackpotStake: cfg.megaJackpotStake,
      dailyJackpotPrize: cfg.dailyJackpotPrize,
      dailyJackpotStake: cfg.dailyJackpotStake,
      slides: cfg.slides,
      adverts: cfg.adverts,
      flashAdverts: cfg.flashAdverts
    });
  }
  function persistSiteConfigSync(preserveUpdatedAtIso, broadcast = true, skipMirror = false) {
    siteConfig.updatedAtIso = preserveUpdatedAtIso || (/* @__PURE__ */ new Date()).toISOString();
    ogAssetCache.clear();
    cache.delete("jackpot_pools_live_v1");
    try {
      if (!fs8.existsSync(dataDir)) fs8.mkdirSync(dataDir, { recursive: true });
      const tmpFile = `${siteConfigFile}.${process.pid}.tmp`;
      fs8.writeFileSync(tmpFile, JSON.stringify(siteConfig, null, 2));
      fs8.renameSync(tmpFile, siteConfigFile);
    } catch {
    }
    if (broadcast) {
      broadcastRealtimeEvent("siteConfig", siteConfig);
    }
    if (!skipMirror) {
      void mirrorAdminDocSet(
        "siteConfig",
        "public",
        siteConfig
      ).catch(() => {
      });
    }
  }
  let siteConfigSyncInFlight = null;
  let lastLocalSiteConfigOverrideAt = 0;
  async function syncSiteConfigFromFirestore(_force = true) {
    if (siteConfigSyncInFlight) return siteConfigSyncInFlight;
    siteConfigSyncInFlight = (async () => {
      try {
        const remote = await fetchFirestorePublicDoc("siteConfig/public");
        if (!remote) return;
        const remoteUpdatedAtIso = typeof remote.updatedAtIso === "string" ? remote.updatedAtIso : "";
        const remoteMs = remoteUpdatedAtIso ? Date.parse(remoteUpdatedAtIso) : 0;
        const localMs = siteConfig.updatedAtIso ? Date.parse(siteConfig.updatedAtIso) : 0;
        const megaUrl = sanitizeMediaUrl(remote.megaJackpotBgUrl);
        const dailyUrl = sanitizeMediaUrl(remote.dailyJackpotBgUrl);
        const casinoUrl = sanitizeMediaUrl(remote.casinoBgUrl);
        const virtualsUrl = sanitizeMediaUrl(remote.virtualsBgUrl);
        const remoteLogoUrl = sanitizeMediaUrl(remote.logoUrl) || DEFAULT_SERVER_LOGO_URL;
        const remoteFaviconUrl = sanitizeMediaUrl(remote.faviconUrl) || DEFAULT_SERVER_FAVICON_URL;
        const remoteAppLogoUrl = sanitizeMediaUrl(remote.appLogoUrl) || DEFAULT_SERVER_LOGO_URL;
        const nextRemoteConfig = {
          siteName: String(remote.siteName || "SwariBet").slice(0, 40) || "SwariBet",
          logoUrl: remoteLogoUrl,
          faviconUrl: remoteFaviconUrl,
          appLogoUrl: remoteAppLogoUrl,
          logoHistory: sanitizeLogoHistory(
            Array.isArray(remote.logoHistory) ? remote.logoHistory : siteConfig.logoHistory,
            [
              { url: remoteLogoUrl, label: "Header Logo", uploadedAtIso: remoteUpdatedAtIso || void 0 },
              { url: remoteFaviconUrl, label: "Browser Favicon", uploadedAtIso: remoteUpdatedAtIso || void 0 },
              { url: remoteAppLogoUrl, label: "App Icon", uploadedAtIso: remoteUpdatedAtIso || void 0 },
              ...siteConfig.logoHistory.map((item) => ({
                url: item.url,
                label: item.label || "Saved Logo",
                uploadedAtIso: item.uploadedAtIso
              }))
            ]
          ),
          openingAnimation: sanitizeOpeningAnimation(remote.openingAnimation),
          openingAnimationUrl: sanitizeMediaUrl(remote.openingAnimationUrl),
          megaJackpotBgUrl: megaUrl,
          megaJackpotBgType: megaUrl ? inferMediaType(megaUrl, remote.megaJackpotBgType) : "image",
          dailyJackpotBgUrl: dailyUrl,
          dailyJackpotBgType: dailyUrl ? inferMediaType(dailyUrl, remote.dailyJackpotBgType) : "image",
          casinoBgUrl: casinoUrl,
          casinoBgType: casinoUrl ? inferMediaType(casinoUrl, remote.casinoBgType) : "image",
          virtualsBgUrl: virtualsUrl,
          virtualsBgType: virtualsUrl ? inferMediaType(virtualsUrl, remote.virtualsBgType) : "image",
          casinoGameImages: sanitizeCasinoGameImages(remote.casinoGameImages),
          megaJackpotPrize: remote.megaJackpotPrize !== void 0 && remote.megaJackpotPrize !== null ? sanitizeJackpotPrize(remote.megaJackpotPrize, siteConfig.megaJackpotPrize) : siteConfig.megaJackpotPrize,
          megaJackpotStake: remote.megaJackpotStake !== void 0 && remote.megaJackpotStake !== null ? sanitizeJackpotStake(remote.megaJackpotStake, siteConfig.megaJackpotStake) : siteConfig.megaJackpotStake,
          dailyJackpotPrize: remote.dailyJackpotPrize !== void 0 && remote.dailyJackpotPrize !== null ? sanitizeJackpotPrize(remote.dailyJackpotPrize, siteConfig.dailyJackpotPrize) : siteConfig.dailyJackpotPrize,
          dailyJackpotStake: remote.dailyJackpotStake !== void 0 && remote.dailyJackpotStake !== null ? sanitizeJackpotStake(remote.dailyJackpotStake, siteConfig.dailyJackpotStake) : siteConfig.dailyJackpotStake,
          slides: Array.isArray(remote.slides) ? remote.slides.slice(0, 20) : siteConfig.slides,
          adverts: Array.isArray(remote.adverts) ? remote.adverts.slice(0, 24) : siteConfig.adverts,
          flashAdverts: Array.isArray(remote.flashAdverts) ? remote.flashAdverts.slice(0, 15) : siteConfig.flashAdverts,
          updatedAtIso: remoteUpdatedAtIso || siteConfig.updatedAtIso || (/* @__PURE__ */ new Date()).toISOString()
        };
        const localIsNewerOrEqual = localMs > 0 && (remoteMs === 0 || remoteMs <= localMs);
        const recentLocalOverride = lastLocalSiteConfigOverrideAt > 0 && Date.now() - lastLocalSiteConfigOverrideAt < 12e4 && remoteMs <= localMs;
        if (!localIsNewerOrEqual && !recentLocalOverride && siteConfigSignature(nextRemoteConfig) !== siteConfigSignature(siteConfig)) {
          siteConfig = nextRemoteConfig;
          persistSiteConfigSync(siteConfig.updatedAtIso, true);
        }
      } catch {
      } finally {
        siteConfigSyncInFlight = null;
      }
    })();
    return siteConfigSyncInFlight;
  }
  let lastSiteConfigSyncAt = 0;
  app.get("/api/site-config", async (_req, res) => {
    if (Date.now() - lastSiteConfigSyncAt > 5e3) {
      lastSiteConfigSyncAt = Date.now();
      await syncSiteConfigFromFirestore(true).catch(() => {
      });
    }
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    res.json({ ok: true, config: siteConfig });
  });
  app.get("/api/realtime-events", async (req, res) => {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();
    realtimeSseClients.add(res);
    if (Date.now() - lastSiteConfigSyncAt > 5e3) {
      lastSiteConfigSyncAt = Date.now();
      await syncSiteConfigFromFirestore(true).catch(() => {
      });
    }
    try {
      res.write(`event: siteConfig
data: ${JSON.stringify(siteConfig)}

`);
      res.write(`event: casinoControl
data: ${JSON.stringify(casinoEngine.getPublicConfig())}

`);
    } catch {
      realtimeSseClients.delete(res);
      return;
    }
    const pingTimer = setInterval(() => {
      try {
        res.write(": ping\n\n");
      } catch {
        realtimeSseClients.delete(res);
        clearInterval(pingTimer);
      }
    }, 2e4);
    req.on("close", () => {
      realtimeSseClients.delete(res);
      clearInterval(pingTimer);
    });
  });
  app.put("/api/site-config", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const prevSignature = siteConfigSignature(siteConfig);
    const body = req.body || {};
    const nextName = String(body.siteName || siteConfig.siteName || "SwariBet").trim().slice(0, 40);
    const nextLogo = body.logoUrl !== void 0 ? sanitizeMediaUrl(body.logoUrl) : siteConfig.logoUrl;
    const nextFavicon = body.faviconUrl !== void 0 ? sanitizeMediaUrl(body.faviconUrl) : siteConfig.faviconUrl;
    const nextAppLogo = body.appLogoUrl !== void 0 ? sanitizeMediaUrl(body.appLogoUrl) : siteConfig.appLogoUrl;
    const nextAnim = body.openingAnimation !== void 0 ? sanitizeOpeningAnimation(body.openingAnimation) : siteConfig.openingAnimation;
    const nextAnimUrl = body.openingAnimationUrl !== void 0 ? sanitizeMediaUrl(body.openingAnimationUrl) : siteConfig.openingAnimationUrl;
    const nextMegaUrl = body.megaJackpotBgUrl !== void 0 ? sanitizeMediaUrl(body.megaJackpotBgUrl) : siteConfig.megaJackpotBgUrl;
    const nextDailyUrl = body.dailyJackpotBgUrl !== void 0 ? sanitizeMediaUrl(body.dailyJackpotBgUrl) : siteConfig.dailyJackpotBgUrl;
    const nextCasinoUrl = body.casinoBgUrl !== void 0 ? sanitizeMediaUrl(body.casinoBgUrl) : siteConfig.casinoBgUrl;
    const nextVirtualsUrl = body.virtualsBgUrl !== void 0 ? sanitizeMediaUrl(body.virtualsBgUrl) : siteConfig.virtualsBgUrl;
    if (Array.isArray(body.slides)) {
      siteConfig.slides = body.slides.slice(0, 20);
    }
    if (Array.isArray(body.adverts)) {
      siteConfig.adverts = body.adverts.slice(0, 24);
    }
    if (Array.isArray(body.flashAdverts)) {
      siteConfig.flashAdverts = body.flashAdverts.slice(0, 15);
    }
    siteConfig.siteName = nextName || "SwariBet";
    siteConfig.logoUrl = nextLogo;
    siteConfig.faviconUrl = nextFavicon;
    siteConfig.appLogoUrl = nextAppLogo;
    const baseLogoHistory = Array.isArray(body.logoHistory) ? sanitizeLogoHistory(body.logoHistory) : siteConfig.logoHistory;
    siteConfig.logoHistory = mergeLogoHistory(baseLogoHistory, [
      { url: nextLogo, label: "Header Logo" },
      { url: nextFavicon, label: "Browser Favicon" },
      { url: nextAppLogo, label: "App Icon" }
    ]);
    siteConfig.openingAnimation = nextAnim;
    siteConfig.openingAnimationUrl = nextAnimUrl;
    siteConfig.megaJackpotBgUrl = nextMegaUrl;
    siteConfig.megaJackpotBgType = nextMegaUrl ? inferMediaType(nextMegaUrl, body.megaJackpotBgType ?? siteConfig.megaJackpotBgType) : "image";
    siteConfig.dailyJackpotBgUrl = nextDailyUrl;
    siteConfig.dailyJackpotBgType = nextDailyUrl ? inferMediaType(nextDailyUrl, body.dailyJackpotBgType ?? siteConfig.dailyJackpotBgType) : "image";
    siteConfig.casinoBgUrl = nextCasinoUrl;
    siteConfig.casinoBgType = nextCasinoUrl ? inferMediaType(nextCasinoUrl, body.casinoBgType ?? siteConfig.casinoBgType) : "image";
    siteConfig.virtualsBgUrl = nextVirtualsUrl;
    siteConfig.virtualsBgType = nextVirtualsUrl ? inferMediaType(nextVirtualsUrl, body.virtualsBgType ?? siteConfig.virtualsBgType) : "image";
    if (body.casinoGameImages !== void 0) {
      siteConfig.casinoGameImages = sanitizeCasinoGameImages(body.casinoGameImages);
    }
    if (body.megaJackpotPrize !== void 0) {
      siteConfig.megaJackpotPrize = sanitizeJackpotPrize(body.megaJackpotPrize, siteConfig.megaJackpotPrize);
    }
    if (body.megaJackpotStake !== void 0) {
      siteConfig.megaJackpotStake = sanitizeJackpotStake(body.megaJackpotStake, siteConfig.megaJackpotStake);
    }
    if (body.dailyJackpotPrize !== void 0) {
      siteConfig.dailyJackpotPrize = sanitizeJackpotPrize(body.dailyJackpotPrize, siteConfig.dailyJackpotPrize);
    }
    if (body.dailyJackpotStake !== void 0) {
      siteConfig.dailyJackpotStake = sanitizeJackpotStake(body.dailyJackpotStake, siteConfig.dailyJackpotStake);
    }
    const nextSignature = siteConfigSignature(siteConfig);
    if (nextSignature === prevSignature) {
      res.json({ ok: true, config: siteConfig, firebaseSaved: true, unchanged: true });
      return;
    }
    const prevMs = siteConfig.updatedAtIso ? Date.parse(siteConfig.updatedAtIso) || 0 : 0;
    const reqMs = typeof body.updatedAtIso === "string" && !Number.isNaN(Date.parse(body.updatedAtIso)) ? Date.parse(body.updatedAtIso) : 0;
    const nextIso = new Date(Math.max(Date.now(), prevMs + 1, reqMs)).toISOString();
    lastLocalSiteConfigOverrideAt = Date.now();
    persistSiteConfigSync(nextIso, true, true);
    const mirrorRes = await mirrorAdminDocSet(
      "siteConfig",
      "public",
      siteConfig
    ).catch(() => ({ mirroredCount: 0 }));
    res.json({ ok: true, config: siteConfig, firebaseSaved: mirrorRes.mirroredCount > 0 });
  });
  app.put("/api/site-config/branding", requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const nextName = String(req.body?.siteName || siteConfig.siteName || "SwariBet").trim().slice(0, 40);
    const nextLogo = req.body?.logoUrl !== void 0 ? sanitizeMediaUrl(req.body.logoUrl) : siteConfig.logoUrl;
    const nextFavicon = req.body?.faviconUrl !== void 0 ? sanitizeMediaUrl(req.body.faviconUrl) : siteConfig.faviconUrl;
    const nextAppLogo = req.body?.appLogoUrl !== void 0 ? sanitizeMediaUrl(req.body.appLogoUrl) : siteConfig.appLogoUrl;
    const nextAnim = req.body?.openingAnimation !== void 0 ? sanitizeOpeningAnimation(req.body.openingAnimation) : siteConfig.openingAnimation;
    const nextAnimUrl = req.body?.openingAnimationUrl !== void 0 ? sanitizeMediaUrl(req.body.openingAnimationUrl) : siteConfig.openingAnimationUrl;
    const nextMegaUrl = req.body?.megaJackpotBgUrl !== void 0 ? sanitizeMediaUrl(req.body.megaJackpotBgUrl) : siteConfig.megaJackpotBgUrl;
    const nextDailyUrl = req.body?.dailyJackpotBgUrl !== void 0 ? sanitizeMediaUrl(req.body.dailyJackpotBgUrl) : siteConfig.dailyJackpotBgUrl;
    const nextCasinoUrl = req.body?.casinoBgUrl !== void 0 ? sanitizeMediaUrl(req.body.casinoBgUrl) : siteConfig.casinoBgUrl;
    const nextVirtualsUrl = req.body?.virtualsBgUrl !== void 0 ? sanitizeMediaUrl(req.body.virtualsBgUrl) : siteConfig.virtualsBgUrl;
    siteConfig.siteName = nextName || "SwariBet";
    siteConfig.logoUrl = nextLogo;
    siteConfig.faviconUrl = nextFavicon;
    siteConfig.appLogoUrl = nextAppLogo;
    const baseBrandingHistory = Array.isArray(req.body?.logoHistory) ? sanitizeLogoHistory(req.body.logoHistory) : siteConfig.logoHistory;
    siteConfig.logoHistory = mergeLogoHistory(baseBrandingHistory, [
      { url: nextLogo, label: "Header Logo" },
      { url: nextFavicon, label: "Browser Favicon" },
      { url: nextAppLogo, label: "App Icon" }
    ]);
    siteConfig.openingAnimation = nextAnim;
    siteConfig.openingAnimationUrl = nextAnimUrl;
    siteConfig.megaJackpotBgUrl = nextMegaUrl;
    siteConfig.megaJackpotBgType = nextMegaUrl ? inferMediaType(nextMegaUrl, req.body?.megaJackpotBgType ?? siteConfig.megaJackpotBgType) : "image";
    siteConfig.dailyJackpotBgUrl = nextDailyUrl;
    siteConfig.dailyJackpotBgType = nextDailyUrl ? inferMediaType(nextDailyUrl, req.body?.dailyJackpotBgType ?? siteConfig.dailyJackpotBgType) : "image";
    siteConfig.casinoBgUrl = nextCasinoUrl;
    siteConfig.casinoBgType = nextCasinoUrl ? inferMediaType(nextCasinoUrl, req.body?.casinoBgType ?? siteConfig.casinoBgType) : "image";
    siteConfig.virtualsBgUrl = nextVirtualsUrl;
    siteConfig.virtualsBgType = nextVirtualsUrl ? inferMediaType(nextVirtualsUrl, req.body?.virtualsBgType ?? siteConfig.virtualsBgType) : "image";
    if (req.body?.casinoGameImages !== void 0) {
      siteConfig.casinoGameImages = sanitizeCasinoGameImages(req.body.casinoGameImages);
    }
    if (req.body?.megaJackpotPrize !== void 0) {
      siteConfig.megaJackpotPrize = sanitizeJackpotPrize(req.body.megaJackpotPrize, siteConfig.megaJackpotPrize);
    }
    if (req.body?.megaJackpotStake !== void 0) {
      siteConfig.megaJackpotStake = sanitizeJackpotStake(req.body.megaJackpotStake, siteConfig.megaJackpotStake);
    }
    if (req.body?.dailyJackpotPrize !== void 0) {
      siteConfig.dailyJackpotPrize = sanitizeJackpotPrize(req.body.dailyJackpotPrize, siteConfig.dailyJackpotPrize);
    }
    if (req.body?.dailyJackpotStake !== void 0) {
      siteConfig.dailyJackpotStake = sanitizeJackpotStake(req.body.dailyJackpotStake, siteConfig.dailyJackpotStake);
    }
    const prevMs = siteConfig.updatedAtIso ? Date.parse(siteConfig.updatedAtIso) || 0 : 0;
    const nextIso = new Date(Math.max(Date.now(), prevMs + 1)).toISOString();
    lastLocalSiteConfigOverrideAt = Date.now();
    persistSiteConfigSync(nextIso, true);
    res.json({ ok: true, config: siteConfig });
  });
  app.get("/api/notifications/recent", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true, notifications: recentBroadcastNotifications });
  });
  app.post("/api/admin/notifications/broadcast", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const authUser = req.authUser;
    const title = String(req.body?.title || "").trim().slice(0, 80);
    const message = String(req.body?.body || "").trim().slice(0, 240);
    const rawUrl = String(req.body?.url || "/").trim().slice(0, 200);
    const safeUrl = rawUrl.startsWith("/") || rawUrl.startsWith("support:") || rawUrl.startsWith("game:") ? rawUrl : "/";
    const playSound = req.body?.playSound !== false;
    const variantRaw = String(req.body?.variant || "alert").toLowerCase();
    const variant = variantRaw === "deposit" ? "deposit" : variantRaw === "default" ? "default" : "alert";
    if (!title || !message) {
      res.status(400).json({ ok: false, error: "Notification title and message are required." });
      return;
    }
    const record = {
      id: `notif_${Date.now()}_${crypto7.randomBytes(3).toString("hex")}`,
      title,
      body: message,
      url: safeUrl,
      playSound,
      variant,
      createdAtIso: (/* @__PURE__ */ new Date()).toISOString()
    };
    recentBroadcastNotifications.unshift(record);
    if (recentBroadcastNotifications.length > 50) {
      recentBroadcastNotifications.length = 50;
    }
    persistNotificationsInboxSync();
    broadcastRealtimeEvent("notification", record);
    let pushSent = 0;
    let pushFailed = 0;
    try {
      const pushUrl = safeUrl.startsWith("/") ? safeUrl : "/";
      const pushRes = await sendPushNotification({
        eventId: `broadcast_${record.id}`,
        category: variant === "deposit" ? "deposits" : "announcements",
        title,
        body: message,
        url: pushUrl,
        targetType: "all",
        createdBy: authUser?.email || authUser?.uid || "admin"
      });
      pushSent = pushRes.sentCount;
      pushFailed = pushRes.failureCount;
    } catch {
    }
    const gmailStatus = getGmailConfigStatus();
    let emailSent = 0;
    let emailFailed = 0;
    if (req.body?.sendEmail !== false && gmailStatus.configured) {
      try {
        const audience = await collectAutomationAudience("all");
        if (audience.emails.length > 0) {
          const emailRes = await sendBulkSwariBetEmails({
            recipients: audience.emails,
            subject: title,
            headline: title,
            body: message,
            ctaLabel: safeUrl.startsWith("support:") ? "Open 24/7 Support" : "Open on SwariBet",
            ctaUrl: safeUrl.startsWith("/") ? safeUrl : "/",
            badge: "SWARIBET ALERT"
          });
          emailSent = emailRes.sent;
          emailFailed = emailRes.failed;
        }
      } catch {
      }
    }
    const smsConfigured = Boolean(
      process.env.AFRICASTALKING_API_KEY && process.env.AFRICASTALKING_USERNAME || process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER
    );
    res.json({
      ok: true,
      notification: record,
      deliveredClients: realtimeSseClients.size,
      pushSent,
      pushFailed,
      emailSent,
      emailFailed,
      emailConfigured: gmailStatus.configured,
      smsConfigured
    });
  });
  app.post("/api/admin/notifications/ai-generate", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const prompt = String(req.body?.prompt || "").trim().slice(0, 500);
    const tone = String(req.body?.tone || "exciting").trim().slice(0, 40);
    if (!prompt) {
      res.status(400).json({ ok: false, error: "Enter a short topic or offer for AI to write." });
      return;
    }
    const { key: apiKey } = await resolveGeminiApiKey();
    const gamesList = CASINO_GAMES.map((g) => g.title).slice(0, 20).join(", ");
    const limits = sasaPayStore.getSettings().limits;
    try {
      const aiRes = await generateFreeAiText({
        geminiApiKey: apiKey,
        prompt: `Write a crisp Kenyan betting notification message for SwariBet.
Topic: ${prompt}
Tone: ${tone}`,
        systemInstruction: `You write short, high-converting push notifications for SwariBet (Kenya, licensed BCLB 42098). Current deposit min is KES ${limits.minDeposit}, withdraw min is KES ${limits.minWithdraw}. Popular games on SwariBet include: ${gamesList}. Never promise guaranteed wins. Return valid JSON with keys: title (max 70 chars), body (max 210 chars), url (one of "/", "/live", "/jackpot", "/casino", "/mybets"), and variant ("alert", "deposit", or "default").`,
        requireJson: true,
        jsonSchema: {
          type: "object",
          properties: {
            title: { type: "string" },
            body: { type: "string" },
            url: { type: "string" },
            variant: { type: "string" }
          },
          required: ["title", "body", "url", "variant"]
        },
        maxTokens: 420
      });
      if (!aiRes.ok) {
        res.status(502).json({ ok: false, error: aiRes.error || "AI generation failed." });
        return;
      }
      const parsed = JSON.parse(aiRes.text || "{}");
      const title = String(parsed.title || "SwariBet Update").trim().slice(0, 80);
      const body = String(parsed.body || "").trim().slice(0, 240);
      const allowedUrls = /* @__PURE__ */ new Set(["/", "/live", "/jackpot", "/casino", "/mybets"]);
      const url = allowedUrls.has(String(parsed.url || "/")) ? String(parsed.url) : "/";
      const variant = parsed.variant === "deposit" ? "deposit" : parsed.variant === "default" ? "default" : "alert";
      if (!body) {
        res.status(502).json({ ok: false, error: "AI returned an empty message. Try a clearer prompt." });
        return;
      }
      res.json({ ok: true, title, body, url, variant, provider: aiRes.provider, model: aiRes.model });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: `AI generator error: ${formatGeminiApiError(err)}`
      });
    }
  });
  const AI_POST_COVER_FILES = {
    sports: "swari_3d_football_live.jpg",
    live: "swari_3d_football_live.jpg",
    jackpot: "swari_3d_mega_jackpot.jpg",
    aviator: "swari_3d_aviator_crash.jpg",
    casino: "swari_3d_spins_tournament.jpg"
  };
  app.get("/api/ai-post-cover/:theme", (req, res) => {
    const rawTheme = String(req.params.theme || "sports").toLowerCase().replace(/[^a-z]/g, "");
    const fileName = AI_POST_COVER_FILES[rawTheme] || AI_POST_COVER_FILES.sports;
    const optimizedPath = path8.resolve(__dirname3, "public", "images", "ai", fileName);
    const imgPath = fs8.existsSync(optimizedPath) ? optimizedPath : path8.resolve(__dirname3, "src", "assets", "images", fileName);
    if (!fs8.existsSync(imgPath)) {
      res.status(404).end();
      return;
    }
    res.setHeader("Content-Type", "image/jpeg");
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.sendFile(imgPath);
  });
  app.get("/api/ai-images/catalog", (_req, res) => {
    const mapPath = path8.join(DATA_DIR2, "ai_image_cdn_map.json");
    try {
      if (fs8.existsSync(mapPath)) {
        const items = JSON.parse(fs8.readFileSync(mapPath, "utf8"));
        res.setHeader("Cache-Control", "public, max-age=300");
        res.json({ ok: true, count: Object.keys(items || {}).length, items });
        return;
      }
    } catch {
    }
    res.json({ ok: true, count: 0, items: {} });
  });
  const AI_AUTOMATION_FILE = path8.join(DATA_DIR2, "ai_automation.json");
  const aiAutomationState = {
    enabled: true,
    dailyAutoPostEnabled: true,
    dailyPushEnabled: true,
    dailyNewClientsPushEnabled: true,
    newDevicePushEnabled: true,
    gmailEnabled: true,
    autoTextPopupsEnabled: true,
    sportsTextAlertsEnabled: true,
    casinoTextAlertsEnabled: true,
    autoPopupIntervalMinutes: 180,
    lastAutoPopupAtMs: 0,
    dailyScheduleHourEat: 9,
    lastDailyRunEatDate: "",
    lastNewClientRunEatDate: "",
    welcomedClientUids: {},
    firstSeenClientMs: {},
    logs: []
  };
  try {
    if (fs8.existsSync(AI_AUTOMATION_FILE)) {
      const parsed = JSON.parse(fs8.readFileSync(AI_AUTOMATION_FILE, "utf8"));
      if (typeof parsed.enabled === "boolean") aiAutomationState.enabled = parsed.enabled;
      if (typeof parsed.dailyAutoPostEnabled === "boolean") aiAutomationState.dailyAutoPostEnabled = parsed.dailyAutoPostEnabled;
      if (typeof parsed.dailyPushEnabled === "boolean") aiAutomationState.dailyPushEnabled = parsed.dailyPushEnabled;
      if (typeof parsed.dailyNewClientsPushEnabled === "boolean") aiAutomationState.dailyNewClientsPushEnabled = parsed.dailyNewClientsPushEnabled;
      if (typeof parsed.newDevicePushEnabled === "boolean") aiAutomationState.newDevicePushEnabled = parsed.newDevicePushEnabled;
      if (typeof parsed.gmailEnabled === "boolean") aiAutomationState.gmailEnabled = parsed.gmailEnabled;
      if (typeof parsed.autoTextPopupsEnabled === "boolean") aiAutomationState.autoTextPopupsEnabled = parsed.autoTextPopupsEnabled;
      if (typeof parsed.sportsTextAlertsEnabled === "boolean") aiAutomationState.sportsTextAlertsEnabled = parsed.sportsTextAlertsEnabled;
      if (typeof parsed.casinoTextAlertsEnabled === "boolean") aiAutomationState.casinoTextAlertsEnabled = parsed.casinoTextAlertsEnabled;
      if (typeof parsed.autoPopupIntervalMinutes === "number" && Number.isFinite(parsed.autoPopupIntervalMinutes)) {
        aiAutomationState.autoPopupIntervalMinutes = Math.max(15, Math.min(1440, Math.round(parsed.autoPopupIntervalMinutes)));
      }
      if (typeof parsed.lastAutoPopupAtMs === "number" && Number.isFinite(parsed.lastAutoPopupAtMs)) {
        aiAutomationState.lastAutoPopupAtMs = Math.max(0, Math.round(parsed.lastAutoPopupAtMs));
      }
      if (typeof parsed.dailyScheduleHourEat === "number" && Number.isFinite(parsed.dailyScheduleHourEat)) {
        aiAutomationState.dailyScheduleHourEat = Math.max(0, Math.min(23, Math.round(parsed.dailyScheduleHourEat)));
      }
      if (typeof parsed.lastDailyRunEatDate === "string") aiAutomationState.lastDailyRunEatDate = parsed.lastDailyRunEatDate;
      if (typeof parsed.lastNewClientRunEatDate === "string") aiAutomationState.lastNewClientRunEatDate = parsed.lastNewClientRunEatDate;
      if (parsed.welcomedClientUids && typeof parsed.welcomedClientUids === "object") {
        aiAutomationState.welcomedClientUids = parsed.welcomedClientUids;
      }
      if (parsed.firstSeenClientMs && typeof parsed.firstSeenClientMs === "object") {
        aiAutomationState.firstSeenClientMs = parsed.firstSeenClientMs;
      }
      if (Array.isArray(parsed.logs)) {
        aiAutomationState.logs = parsed.logs.slice(0, 40);
      }
    }
  } catch {
  }
  function persistAiAutomationSync() {
    const payload = {
      ...aiAutomationState,
      logs: aiAutomationState.logs.slice(0, 40),
      updatedAtIso: (/* @__PURE__ */ new Date()).toISOString()
    };
    try {
      fs8.mkdirSync(DATA_DIR2, { recursive: true });
      const tmp = `${AI_AUTOMATION_FILE}.${process.pid}.tmp`;
      fs8.writeFileSync(tmp, JSON.stringify(payload, null, 2));
      fs8.renameSync(tmp, AI_AUTOMATION_FILE);
    } catch {
    }
    void mirrorAdminDocSet("adminSettings", "aiAutomation", {
      enabled: payload.enabled,
      dailyAutoPostEnabled: payload.dailyAutoPostEnabled,
      dailyPushEnabled: payload.dailyPushEnabled,
      dailyNewClientsPushEnabled: payload.dailyNewClientsPushEnabled,
      newDevicePushEnabled: payload.newDevicePushEnabled,
      gmailEnabled: payload.gmailEnabled,
      autoTextPopupsEnabled: payload.autoTextPopupsEnabled,
      sportsTextAlertsEnabled: payload.sportsTextAlertsEnabled,
      casinoTextAlertsEnabled: payload.casinoTextAlertsEnabled,
      autoPopupIntervalMinutes: payload.autoPopupIntervalMinutes,
      lastAutoPopupAtMs: payload.lastAutoPopupAtMs,
      dailyScheduleHourEat: payload.dailyScheduleHourEat,
      lastDailyRunEatDate: payload.lastDailyRunEatDate,
      lastNewClientRunEatDate: payload.lastNewClientRunEatDate,
      logs: payload.logs.slice(0, 25),
      updatedAtIso: payload.updatedAtIso
    }).catch(() => {
    });
  }
  const SMS_CONFIG_FILE = path8.join(DATA_DIR2, "sms_config.json");
  const defaultSmsConfig = () => ({
    provider: process.env.AFRICASTALKING_API_KEY ? "africastalking" : process.env.TWILIO_ACCOUNT_SID ? "twilio" : "none",
    atUsername: String(process.env.AFRICASTALKING_USERNAME || "").trim(),
    atApiKey: String(process.env.AFRICASTALKING_API_KEY || "").trim(),
    atSenderId: String(process.env.AFRICASTALKING_SENDER_ID || "SWARI").trim(),
    twilioAccountSid: String(process.env.TWILIO_ACCOUNT_SID || "").trim(),
    twilioAuthToken: String(process.env.TWILIO_AUTH_TOKEN || "").trim(),
    twilioFromNumber: String(process.env.TWILIO_FROM_NUMBER || "").trim(),
    autoSmsEnabled: false,
    smsOnDeposit: true,
    smsOnWithdraw: true,
    smsOnAdminWithdraw: true,
    smsOnWelcome: false,
    alertPhone: "",
    updatedAtIso: (/* @__PURE__ */ new Date()).toISOString()
  });
  let smsConfigStore = defaultSmsConfig();
  try {
    if (fs8.existsSync(SMS_CONFIG_FILE)) {
      const parsed = JSON.parse(fs8.readFileSync(SMS_CONFIG_FILE, "utf8"));
      smsConfigStore = { ...smsConfigStore, ...parsed };
    }
  } catch {
  }
  function persistSmsConfigSync(skipMirror = false) {
    smsConfigStore.updatedAtIso = (/* @__PURE__ */ new Date()).toISOString();
    try {
      fs8.mkdirSync(DATA_DIR2, { recursive: true });
      const tmp = `${SMS_CONFIG_FILE}.${process.pid}.tmp`;
      fs8.writeFileSync(tmp, JSON.stringify(smsConfigStore, null, 2), { mode: 384 });
      fs8.renameSync(tmp, SMS_CONFIG_FILE);
    } catch {
    }
    if (!skipMirror) {
      void mirrorAdminDocSet(
        "adminSettings",
        "sms",
        smsConfigStore
      ).catch(() => {
      });
    }
  }
  function getPublicSmsConfig() {
    const mask = (s) => s && s.length > 6 ? `${s.slice(0, 3)}\u2022\u2022\u2022\u2022${s.slice(-3)}` : s ? "\u2022\u2022\u2022\u2022" : "";
    const atKey = smsConfigStore.atApiKey || String(process.env.AFRICASTALKING_API_KEY || "").trim();
    const atUser = smsConfigStore.atUsername || String(process.env.AFRICASTALKING_USERNAME || "").trim();
    const twSid = smsConfigStore.twilioAccountSid || String(process.env.TWILIO_ACCOUNT_SID || "").trim();
    const twTok = smsConfigStore.twilioAuthToken || String(process.env.TWILIO_AUTH_TOKEN || "").trim();
    const twFrom = smsConfigStore.twilioFromNumber || String(process.env.TWILIO_FROM_NUMBER || "").trim();
    return {
      provider: smsConfigStore.provider,
      atUsername: atUser,
      atApiKeyConfigured: Boolean(atKey),
      atApiKeyMasked: mask(atKey),
      atSenderId: smsConfigStore.atSenderId || String(process.env.AFRICASTALKING_SENDER_ID || "SWARI").trim(),
      twilioAccountSid: twSid,
      twilioAuthTokenConfigured: Boolean(twTok),
      twilioAuthTokenMasked: mask(twTok),
      twilioFromNumber: twFrom,
      autoSmsEnabled: Boolean(smsConfigStore.autoSmsEnabled),
      smsOnDeposit: Boolean(smsConfigStore.smsOnDeposit),
      smsOnWithdraw: Boolean(smsConfigStore.smsOnWithdraw),
      smsOnAdminWithdraw: Boolean(smsConfigStore.smsOnAdminWithdraw),
      smsOnWelcome: Boolean(smsConfigStore.smsOnWelcome),
      alertPhone: smsConfigStore.alertPhone || "",
      smsConfigured: Boolean(atKey && atUser || twSid && twTok && twFrom),
      updatedAtIso: smsConfigStore.updatedAtIso
    };
  }
  async function sendConfiguredSms(toRaw, messageRaw) {
    const message = String(messageRaw || "").trim().slice(0, 480);
    const recipients = String(toRaw || "").split(",").map((s) => s.trim()).map((s) => /^0[17][0-9]{8}$/.test(s) ? `+254${s.slice(1)}` : s).filter((s) => /^\+?[0-9]{9,15}$/.test(s)).map((s) => s.startsWith("+") ? s : `+${s}`).slice(0, 100);
    if (!message || recipients.length === 0) {
      return { ok: false, error: "Provide valid phone numbers (e.g. +2547XXXXXXXX or 07XXXXXXXX) and a message." };
    }
    const atKey = (smsConfigStore.atApiKey || String(process.env.AFRICASTALKING_API_KEY || "")).trim();
    const atUser = (smsConfigStore.atUsername || String(process.env.AFRICASTALKING_USERNAME || "")).trim();
    const atFrom = (smsConfigStore.atSenderId || String(process.env.AFRICASTALKING_SENDER_ID || "SWARI")).trim();
    const twSid = (smsConfigStore.twilioAccountSid || String(process.env.TWILIO_ACCOUNT_SID || "")).trim();
    const twToken = (smsConfigStore.twilioAuthToken || String(process.env.TWILIO_AUTH_TOKEN || "")).trim();
    const twFrom = (smsConfigStore.twilioFromNumber || String(process.env.TWILIO_FROM_NUMBER || "")).trim();
    const preferTwilio = smsConfigStore.provider === "twilio";
    const tryAt = async () => {
      if (!atKey || !atUser) return null;
      const endpoint = atUser.toLowerCase() === "sandbox" ? "https://api.sandbox.africastalking.com/version1/messaging" : "https://api.africastalking.com/version1/messaging";
      const form = new URLSearchParams({
        username: atUser,
        to: recipients.join(","),
        message,
        ...atFrom && atUser.toLowerCase() !== "sandbox" ? { from: atFrom } : {}
      });
      const smsRes = await fetch(endpoint, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/x-www-form-urlencoded",
          apiKey: atKey
        },
        body: form.toString(),
        signal: AbortSignal.timeout(15e3)
      });
      const data = await smsRes.json().catch(() => ({}));
      if (!smsRes.ok) {
        return { ok: false, provider: "africastalking", error: `SMS failed (HTTP ${smsRes.status}).`, raw: data };
      }
      return { ok: true, provider: "africastalking", sent: recipients.length, raw: data };
    };
    const tryTwilio = async () => {
      if (!twSid || !twToken || !twFrom) return null;
      let sent = 0;
      let failed = 0;
      let lastError = "";
      const authHeader = `Basic ${Buffer.from(`${twSid}:${twToken}`).toString("base64")}`;
      for (const phone of recipients) {
        try {
          const form = new URLSearchParams({ To: phone, From: twFrom, Body: message });
          const r = await fetch(
            `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twSid)}/Messages.json`,
            {
              method: "POST",
              headers: { Authorization: authHeader, "Content-Type": "application/x-www-form-urlencoded" },
              body: form.toString(),
              signal: AbortSignal.timeout(15e3)
            }
          );
          if (r.ok) sent += 1;
          else {
            failed += 1;
            lastError = `HTTP ${r.status}`;
          }
        } catch (err) {
          failed += 1;
          lastError = err instanceof Error ? err.message : "Network error";
        }
      }
      return { ok: sent > 0, provider: "twilio", sent, failed, ...lastError ? { error: lastError } : {} };
    };
    try {
      const first = preferTwilio ? await tryTwilio() : await tryAt();
      if (first) return first;
      const second = preferTwilio ? await tryAt() : await tryTwilio();
      if (second) return second;
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "SMS request failed." };
    }
    return {
      ok: false,
      error: "SMS provider is not configured. Save Africa's Talking or Twilio credentials in Admin \u2192 Auto SMS Settings."
    };
  }
  const ADMIN_DIRECT_WITHDRAWALS_FILE = path8.join(DATA_DIR2, "admin_direct_withdrawals.json");
  let adminDirectWithdrawals = [];
  try {
    if (fs8.existsSync(ADMIN_DIRECT_WITHDRAWALS_FILE)) {
      const parsed = JSON.parse(fs8.readFileSync(ADMIN_DIRECT_WITHDRAWALS_FILE, "utf8"));
      if (Array.isArray(parsed)) adminDirectWithdrawals = parsed.slice(0, 200);
    }
  } catch {
    adminDirectWithdrawals = [];
  }
  function persistAdminDirectWithdrawalsSync(latest) {
    try {
      fs8.mkdirSync(DATA_DIR2, { recursive: true });
      const tmp = `${ADMIN_DIRECT_WITHDRAWALS_FILE}.${process.pid}.tmp`;
      fs8.writeFileSync(tmp, JSON.stringify(adminDirectWithdrawals.slice(0, 200), null, 2), { mode: 384 });
      fs8.renameSync(tmp, ADMIN_DIRECT_WITHDRAWALS_FILE);
    } catch {
    }
    if (latest) {
      void mirrorAdminDocSet(
        "adminDirectWithdrawals",
        latest.reference,
        latest
      ).catch(() => {
      });
    }
    void mirrorAdminDocSet("adminSettings", "directWithdrawalsHistory", {
      items: adminDirectWithdrawals.slice(0, 80),
      updatedAtIso: (/* @__PURE__ */ new Date()).toISOString()
    }).catch(() => {
    });
  }
  async function hydratePermanentAdminConfigsFromFirestore() {
    try {
      const [remoteInt, remoteSasa, remoteAi, remoteInbox, remoteSms, remoteDirectWdr] = await Promise.all([
        readAdminDoc("adminIntegrations", "config").catch(() => null),
        readAdminDoc("sasapayConfig", "public").catch(() => null),
        readAdminDoc("adminSettings", "aiAutomation").catch(() => null),
        readAdminDoc("adminSettings", "notificationsInbox").catch(() => null),
        readAdminDoc("adminSettings", "sms").catch(() => null),
        readAdminDoc("adminSettings", "directWithdrawalsHistory").catch(() => null)
      ]);
      if (remoteInt?.payment?.gateways) {
        const defs = defaultAdminIntegrations();
        const remoteMs = Date.parse(String(remoteInt.updatedAtIso || "")) || 0;
        const localMs = Date.parse(String(adminIntegrationsStore.updatedAtIso || "")) || 0;
        const hasLocalKeys = Boolean(adminIntegrationsStore.sports.apiKey) || Object.values(adminIntegrationsStore.payment.gateways).some((g) => Boolean(g.apiKey || g.secretKey));
        if (!hasLocalKeys || remoteMs >= localMs) {
          adminIntegrationsStore = {
            payment: {
              primaryProvider: remoteInt.payment.primaryProvider || defs.payment.primaryProvider,
              gateways: {
                sasapay: sanitizeGatewayConfig("sasapay", remoteInt.payment.gateways.sasapay || {}, defs.payment.gateways.sasapay),
                astropay: sanitizeGatewayConfig("astropay", remoteInt.payment.gateways.astropay || {}, defs.payment.gateways.astropay),
                paystack: sanitizeGatewayConfig("paystack", remoteInt.payment.gateways.paystack || {}, defs.payment.gateways.paystack),
                daraja: sanitizeGatewayConfig("daraja", remoteInt.payment.gateways.daraja || {}, defs.payment.gateways.daraja),
                custom: sanitizeGatewayConfig("custom", remoteInt.payment.gateways.custom || {}, defs.payment.gateways.custom)
              }
            },
            sports: remoteInt.sports ? {
              provider: remoteInt.sports.provider === "custom" ? "custom" : "sportscore",
              baseUrl: String(remoteInt.sports.baseUrl || defs.sports.baseUrl),
              apiKey: String(remoteInt.sports.apiKey || ""),
              apiKeyHeader: sanitizeHeaderName(remoteInt.sports.apiKeyHeader, "X-Api-Key"),
              liveEndpoint: sanitizeApiPath(remoteInt.sports.liveEndpoint, defs.sports.liveEndpoint),
              fixturesEndpoint: sanitizeApiPath(remoteInt.sports.fixturesEndpoint, defs.sports.fixturesEndpoint)
            } : adminIntegrationsStore.sports,
            updatedAtIso: String(remoteInt.updatedAtIso || (/* @__PURE__ */ new Date()).toISOString())
          };
          try {
            if (!fs8.existsSync(DATA_DIR2)) fs8.mkdirSync(DATA_DIR2, { recursive: true });
            fs8.writeFileSync(API_INTEGRATIONS_FILE, JSON.stringify(adminIntegrationsStore, null, 2), { mode: 384 });
          } catch {
          }
          clearSasaPayTokenCache();
        }
      }
      if (remoteSasa?.environment || remoteSasa?.channels || remoteSasa?.limits) {
        sasaPayStore.updateSettings({
          ...remoteSasa.environment ? { environment: remoteSasa.environment } : {},
          ...remoteSasa.channels ? { channels: remoteSasa.channels } : {},
          ...remoteSasa.limits ? { limits: remoteSasa.limits } : {}
        });
      }
      if (remoteAi) {
        if (typeof remoteAi.enabled === "boolean") aiAutomationState.enabled = remoteAi.enabled;
        if (typeof remoteAi.dailyAutoPostEnabled === "boolean") aiAutomationState.dailyAutoPostEnabled = remoteAi.dailyAutoPostEnabled;
        if (typeof remoteAi.dailyPushEnabled === "boolean") aiAutomationState.dailyPushEnabled = remoteAi.dailyPushEnabled;
        if (typeof remoteAi.dailyNewClientsPushEnabled === "boolean") aiAutomationState.dailyNewClientsPushEnabled = remoteAi.dailyNewClientsPushEnabled;
        if (typeof remoteAi.newDevicePushEnabled === "boolean") aiAutomationState.newDevicePushEnabled = remoteAi.newDevicePushEnabled;
        if (typeof remoteAi.gmailEnabled === "boolean") aiAutomationState.gmailEnabled = remoteAi.gmailEnabled;
        if (typeof remoteAi.autoTextPopupsEnabled === "boolean") aiAutomationState.autoTextPopupsEnabled = remoteAi.autoTextPopupsEnabled;
        if (typeof remoteAi.sportsTextAlertsEnabled === "boolean") aiAutomationState.sportsTextAlertsEnabled = remoteAi.sportsTextAlertsEnabled;
        if (typeof remoteAi.casinoTextAlertsEnabled === "boolean") aiAutomationState.casinoTextAlertsEnabled = remoteAi.casinoTextAlertsEnabled;
        if (typeof remoteAi.autoPopupIntervalMinutes === "number" && Number.isFinite(remoteAi.autoPopupIntervalMinutes)) {
          aiAutomationState.autoPopupIntervalMinutes = Math.max(15, Math.min(1440, Math.round(remoteAi.autoPopupIntervalMinutes)));
        }
        if (typeof remoteAi.lastAutoPopupAtMs === "number" && Number.isFinite(remoteAi.lastAutoPopupAtMs)) {
          aiAutomationState.lastAutoPopupAtMs = Math.max(0, Math.round(remoteAi.lastAutoPopupAtMs));
        }
        if (typeof remoteAi.dailyScheduleHourEat === "number" && Number.isFinite(remoteAi.dailyScheduleHourEat)) {
          aiAutomationState.dailyScheduleHourEat = Math.max(0, Math.min(23, Math.round(remoteAi.dailyScheduleHourEat)));
        }
        if (typeof remoteAi.lastDailyRunEatDate === "string" && remoteAi.lastDailyRunEatDate) {
          aiAutomationState.lastDailyRunEatDate = remoteAi.lastDailyRunEatDate;
        }
        if (typeof remoteAi.lastNewClientRunEatDate === "string" && remoteAi.lastNewClientRunEatDate) {
          aiAutomationState.lastNewClientRunEatDate = remoteAi.lastNewClientRunEatDate;
        }
        if (Array.isArray(remoteAi.logs) && remoteAi.logs.length > 0 && aiAutomationState.logs.length === 0) {
          aiAutomationState.logs = remoteAi.logs.slice(0, 40);
        }
      }
      if (Array.isArray(remoteInbox?.items) && remoteInbox.items.length > 0) {
        const merged = /* @__PURE__ */ new Map();
        for (const item of [...remoteInbox.items, ...recentBroadcastNotifications]) {
          if (item?.id && !merged.has(item.id)) merged.set(item.id, item);
        }
        recentBroadcastNotifications.length = 0;
        recentBroadcastNotifications.push(
          ...Array.from(merged.values()).sort((a, b) => (Date.parse(b.createdAtIso) || 0) - (Date.parse(a.createdAtIso) || 0)).slice(0, 50)
        );
      }
      if (remoteSms && typeof remoteSms === "object") {
        smsConfigStore = { ...smsConfigStore, ...remoteSms };
        persistSmsConfigSync(true);
      }
      if (Array.isArray(remoteDirectWdr?.items) && remoteDirectWdr.items.length > 0) {
        const merged = /* @__PURE__ */ new Map();
        for (const item of [...remoteDirectWdr.items, ...adminDirectWithdrawals]) {
          if (item?.reference && !merged.has(item.reference)) merged.set(item.reference, item);
        }
        adminDirectWithdrawals = Array.from(merged.values()).sort((a, b) => (Date.parse(b.createdAtIso) || 0) - (Date.parse(a.createdAtIso) || 0)).slice(0, 200);
      }
      await getPushConfig().catch(() => {
      });
    } catch {
    }
  }
  function recordAiAutomationLog(entry) {
    const full = {
      ...entry,
      id: `aiauto_${Date.now()}_${crypto7.randomBytes(3).toString("hex")}`,
      createdAtIso: (/* @__PURE__ */ new Date()).toISOString()
    };
    aiAutomationState.logs.unshift(full);
    if (aiAutomationState.logs.length > 40) {
      aiAutomationState.logs.length = 40;
    }
    persistAiAutomationSync();
    return full;
  }
  function getNairobiDateAndHour(nowMs = Date.now()) {
    const dt = new Date(nowMs);
    const dateKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi" }).format(dt);
    const hourStr = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      hour12: false,
      timeZone: "Africa/Nairobi"
    }).format(dt);
    return { dateKey, hour: Number(hourStr) || 0 };
  }
  async function collectAutomationAudience(mode) {
    const cutoffMs = Date.now() - 72 * 36e5;
    const allEmailMap = /* @__PURE__ */ new Map();
    const createdMsByUid = /* @__PURE__ */ new Map();
    for (const [uid, ms] of Object.entries(aiAutomationState.firstSeenClientMs)) {
      if (Number.isFinite(ms)) createdMsByUid.set(uid, ms);
    }
    for (const p of playersMonitorStore.values()) {
      if (p.email && isDeliverablePlayerEmail(p.email)) {
        allEmailMap.set(p.uid, p.email.trim().toLowerCase());
      }
      if (!createdMsByUid.has(p.uid)) {
        const ts = Date.parse(p.updatedAtIso || "");
        if (Number.isFinite(ts)) createdMsByUid.set(p.uid, ts);
      }
    }
    const pushDevices = await listRegisteredPushDevices().catch(() => []);
    for (const dev of pushDevices) {
      if (dev.email && isDeliverablePlayerEmail(dev.email) && !allEmailMap.has(dev.uid)) {
        allEmailMap.set(dev.uid, dev.email.trim().toLowerCase());
      }
      const ts = Date.parse(dev.createdAtIso || "");
      if (Number.isFinite(ts) && (!createdMsByUid.has(dev.uid) || ts < (createdMsByUid.get(dev.uid) || Infinity))) {
        createdMsByUid.set(dev.uid, ts);
      }
    }
    try {
      const app2 = await getPrimaryAdminApp();
      if (app2) {
        const { getAuth } = await import("firebase-admin/auth");
        const listRes = await getAuth(app2).listUsers(500);
        for (const u of listRes.users) {
          if (u.email && isDeliverablePlayerEmail(u.email)) {
            allEmailMap.set(u.uid, u.email.trim().toLowerCase());
          }
          const created = u.metadata?.creationTime ? Date.parse(u.metadata.creationTime) : 0;
          if (created > 0) {
            createdMsByUid.set(u.uid, created);
          }
        }
      }
    } catch {
    }
    const allUids = Array.from(/* @__PURE__ */ new Set([...allEmailMap.keys(), ...pushDevices.map((d) => d.uid)]));
    const newClientUids = allUids.filter((uid) => {
      const ts = createdMsByUid.get(uid) || 0;
      return ts >= cutoffMs;
    });
    const targetUids = mode === "new_clients" ? newClientUids : allUids;
    const emails = Array.from(
      new Set(
        targetUids.map((uid) => allEmailMap.get(uid)).filter((em) => Boolean(em && isDeliverablePlayerEmail(em)))
      )
    );
    const totalEmailCount = new Set(Array.from(allEmailMap.values())).size;
    return {
      uids: targetUids,
      emails,
      newClientCount: newClientUids.length,
      totalEmailCount
    };
  }
  let aiAutoPostInFlight = false;
  async function runAiAutoPostAndPublish(params) {
    if (aiAutoPostInFlight) {
      return {
        ok: false,
        error: "An AI auto-post run is already in progress. Please wait a few seconds.",
        pushSent: 0,
        pushFailed: 0,
        emailSent: 0,
        emailFailed: 0,
        emailConfigured: getGmailConfigStatus().configured
      };
    }
    aiAutoPostInFlight = true;
    try {
      const { key: apiKey } = await resolveGeminiApiKey();
      const freeAiStatus = getFreeAiStatus(Boolean(apiKey));
      if (!freeAiStatus.anyConfigured) {
        const errText = "No AI provider is configured on the server. Add Groq, OpenRouter, Cloudflare Workers AI, or Ollama in Admin AI Providers, or set GEMINI_API_KEY.";
        recordAiAutomationLog({
          mode: params.mode,
          status: "error",
          postTitle: "AI Auto-Post Skipped",
          pushTitle: "",
          pushSent: 0,
          pushFailed: 0,
          emailSent: 0,
          emailFailed: 0,
          note: errText,
          actor: params.actorEmail || "system"
        });
        return {
          ok: false,
          error: errText,
          pushSent: 0,
          pushFailed: 0,
          emailSent: 0,
          emailFailed: 0,
          emailConfigured: getGmailConfigStatus().configured
        };
      }
      const feed = await getLiveSportsbookMatches().catch(() => null);
      const now = Date.now();
      const topMatchesSummary = (feed?.matches || []).filter((m) => isFreshSportsbookMatch(m, now)).slice(0, 6).map((m) => `${m.homeTeam} vs ${m.awayTeam} (${m.league}, ${m.startTimeLabel || m.kickoff})`).join("; ");
      const limits = sasaPayStore.getSettings().limits;
      const gamesList = CASINO_GAMES.slice(0, 12).map((g) => g.title).join(", ");
      const { dateKey } = getNairobiDateAndHour(now);
      const promptContext = params.mode === "new_clients" ? `Create a warm, energetic daily welcome & first-bet post for NEW SwariBet clients who joined in the last 3 days (${dateKey} EAT). Highlight tonight's real fixtures: ${topMatchesSummary || "Premier League, EFL & top European football"}, instant M-Pesa deposits from KES ${limits.minDeposit}, and Aviator/Crash games (${gamesList}).${params.customTopic ? `
Admin focus: ${params.customTopic}` : ""}` : `Create today's autonomous SwariBet highlight post, push notification, and player Gmail digest for ${dateKey} (East Africa Time). Ground it in today's REAL upcoming highlights: ${topMatchesSummary || "Premier League, EFL & European football"}, jackpots, and top games (${gamesList}). Min deposit KES ${limits.minDeposit}, instant M-Pesa payouts.${params.customTopic ? `
Admin focus: ${params.customTopic}` : ""}`;
      const aiRes = await generateFreeAiText({
        geminiApiKey: apiKey,
        prompt: promptContext,
        systemInstruction: 'You are the autonomous growth editor for SwariBet Kenya (licensed BCLB 42098, 18+ play responsibly, never promise guaranteed wins). Write crisp, modern editorial copy designed to pair with a clean full-bleed 3D widescreen hero photograph \u2014 never ask for cluttered poster borders or heavy overlays. Return valid JSON matching the exact keys: postTitle (<= 72 chars), postSubtitle (<= 160 chars), postBadge (<= 22 chars), ctaLabel (<= 24 chars), target (one of ["sports","live","jackpots","casino","aviator"]), coverTheme (one of ["sports","live","jackpot","aviator","casino"]), pushTitle (<= 68 chars), pushBody (<= 190 chars), emailSubject (<= 90 chars), emailBody (<= 520 chars).',
        requireJson: true,
        jsonSchema: {
          type: "object",
          properties: {
            postTitle: { type: "string" },
            postSubtitle: { type: "string" },
            postBadge: { type: "string" },
            ctaLabel: { type: "string" },
            target: { type: "string" },
            coverTheme: { type: "string" },
            pushTitle: { type: "string" },
            pushBody: { type: "string" },
            emailSubject: { type: "string" },
            emailBody: { type: "string" }
          },
          required: [
            "postTitle",
            "postSubtitle",
            "postBadge",
            "ctaLabel",
            "target",
            "coverTheme",
            "pushTitle",
            "pushBody",
            "emailSubject",
            "emailBody"
          ]
        },
        maxTokens: 700
      });
      if (!aiRes.ok) {
        throw new Error(aiRes.error || "All configured AI providers failed.");
      }
      const aiProviderNote = aiRes.provider ? ` \xB7 AI: ${aiRes.provider}` : "";
      const parsed = JSON.parse(aiRes.text || "{}");
      const postTitle = String(parsed.postTitle || "Tonight's Top Football Highlights").trim().slice(0, 96);
      const postSubtitle = String(parsed.postSubtitle || "Check live EAT odds on SwariBet and build your multibet.").trim().slice(0, 195);
      const postBadge = String(parsed.postBadge || (params.mode === "new_clients" ? "NEW PLAYER" : "DAILY PICKS")).trim().slice(0, 28);
      const ctaLabel = String(parsed.ctaLabel || "Bet Now").trim().slice(0, 32);
      const allowedTargets = /* @__PURE__ */ new Set(["sports", "live", "jackpots", "casino", "aviator"]);
      const target = allowedTargets.has(String(parsed.target || "").toLowerCase()) ? String(parsed.target).toLowerCase() : "sports";
      const coverTheme = AI_POST_COVER_FILES[String(parsed.coverTheme || "").toLowerCase()] ? String(parsed.coverTheme).toLowerCase() : target === "jackpots" ? "jackpot" : target;
      const pushTitle = String(parsed.pushTitle || postTitle).trim().slice(0, 80);
      const pushBody = String(parsed.pushBody || postSubtitle).trim().slice(0, 220);
      const emailSubject = String(parsed.emailSubject || pushTitle).trim().slice(0, 120);
      const emailBody = String(parsed.emailBody || `${postSubtitle}

${pushBody}`).trim().slice(0, 900);
      const targetUrl = target === "sports" ? "/" : target === "jackpots" ? "/jackpot" : `/${target}`;
      let publishedAdvert;
      if (params.publishAdvert !== false) {
        const advert = {
          id: `ai_post_${Date.now()}_${crypto7.randomBytes(2).toString("hex")}`,
          badge: postBadge,
          title: postTitle,
          subtitle: postSubtitle,
          imageUrl: `/api/ai-post-cover/${coverTheme}`,
          mediaType: "image",
          ctaLabel,
          target,
          active: true,
          createdAtIso: (/* @__PURE__ */ new Date()).toISOString()
        };
        const existingManual = siteConfig.adverts.filter((a) => !a.id.startsWith("ai_post_"));
        const existingAi = siteConfig.adverts.filter((a) => a.id.startsWith("ai_post_")).slice(0, 2);
        siteConfig.adverts = [advert, ...existingAi, ...existingManual].slice(0, 24);
        persistSiteConfigSync();
        publishedAdvert = advert;
      }
      const notifRecord = {
        id: `notif_ai_${Date.now()}_${crypto7.randomBytes(3).toString("hex")}`,
        title: pushTitle,
        body: pushBody,
        url: targetUrl,
        playSound: true,
        variant: "alert",
        createdAtIso: (/* @__PURE__ */ new Date()).toISOString()
      };
      recentBroadcastNotifications.unshift(notifRecord);
      if (recentBroadcastNotifications.length > 50) recentBroadcastNotifications.length = 50;
      persistNotificationsInboxSync();
      if (params.mode !== "new_clients") {
        broadcastRealtimeEvent("notification", notifRecord);
      }
      const audience = await collectAutomationAudience(params.mode === "new_clients" ? "new_clients" : "all");
      let pushSent = 0;
      let pushFailed = 0;
      const shouldPush = params.mode === "manual" || params.mode === "daily" && aiAutomationState.dailyPushEnabled || params.mode === "new_clients" && aiAutomationState.dailyNewClientsPushEnabled;
      if (shouldPush) {
        if (params.mode === "new_clients") {
          if (audience.uids.length > 0) {
            const pushRes = await sendPushNotification({
              eventId: `ai_newclients_${dateKey}_${Date.now()}`,
              category: "welcome",
              title: pushTitle,
              body: pushBody,
              url: targetUrl,
              targetType: "selected",
              targetUids: audience.uids,
              createdBy: params.actorEmail || "system:ai-new-clients"
            });
            pushSent = pushRes.sentCount;
            pushFailed = pushRes.failureCount;
          }
        } else {
          const pushRes = await sendPushNotification({
            eventId: `ai_daily_${dateKey}_${Date.now()}`,
            category: "announcements",
            title: pushTitle,
            body: pushBody,
            url: targetUrl,
            targetType: "all",
            createdBy: params.actorEmail || "system:ai-daily"
          });
          pushSent = pushRes.sentCount;
          pushFailed = pushRes.failureCount;
        }
      }
      let emailSent = 0;
      let emailFailed = 0;
      const gmailStatus = getGmailConfigStatus();
      let emailNote = "";
      if (aiAutomationState.gmailEnabled && gmailStatus.configured && audience.emails.length > 0) {
        const publicSiteOrigin = (process.env.APP_URL || "https://swaribet.shop").replace(/\/+$/, "");
        const emailImageUrl = `${publicSiteOrigin}/api/ai-post-cover/${coverTheme}`;
        const bulkRes = await sendBulkSwariBetEmails({
          recipients: audience.emails,
          subject: emailSubject,
          headline: postTitle,
          body: emailBody,
          ctaLabel,
          ctaUrl: targetUrl,
          badge: postBadge,
          imageUrl: emailImageUrl
        });
        emailSent = bulkRes.sent;
        emailFailed = bulkRes.failed;
        if (bulkRes.lastError) emailNote = ` \xB7 Gmail note: ${bulkRes.lastError}`;
      } else if (!gmailStatus.configured) {
        emailNote = " \xB7 Gmail env vars not set yet";
      }
      const log = recordAiAutomationLog({
        mode: params.mode,
        status: pushFailed > 0 || emailFailed > 0 ? "partial" : "ok",
        postTitle,
        pushTitle,
        advertId: publishedAdvert?.id,
        pushSent,
        pushFailed,
        emailSent,
        emailFailed,
        note: `${publishedAdvert ? "Published to homepage adverts \xB7 " : ""}Push ${pushSent} sent / ${pushFailed} failed \xB7 Gmail ${emailSent} sent / ${emailFailed} failed${emailNote}${aiProviderNote}`,
        actor: params.actorEmail || "system:ai-autonomous"
      });
      return {
        ok: true,
        advert: publishedAdvert,
        notification: notifRecord,
        pushSent,
        pushFailed,
        emailSent,
        emailFailed,
        emailConfigured: gmailStatus.configured,
        log
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Autonomous AI auto-post failed.";
      const log = recordAiAutomationLog({
        mode: params.mode,
        status: "error",
        postTitle: "AI Auto-Post Failed",
        pushTitle: "",
        pushSent: 0,
        pushFailed: 0,
        emailSent: 0,
        emailFailed: 0,
        note: errMsg.slice(0, 220),
        actor: params.actorEmail || "system:ai-autonomous"
      });
      return {
        ok: false,
        error: errMsg,
        pushSent: 0,
        pushFailed: 0,
        emailSent: 0,
        emailFailed: 0,
        emailConfigured: getGmailConfigStatus().configured,
        log
      };
    } finally {
      aiAutoPostInFlight = false;
    }
  }
  let aiTextPopupsInFlight = false;
  async function runAiTextOnlyPopups(params) {
    if (aiTextPopupsInFlight) {
      return {
        ok: false,
        error: "An AI text popup dispatch is already running. Please wait a few seconds.",
        notifications: [],
        pushSent: 0,
        pushFailed: 0
      };
    }
    const scope = params.scope || "both";
    const wantSports = scope === "sports" || scope === "both" && aiAutomationState.sportsTextAlertsEnabled;
    const wantCasino = scope === "casino" || scope === "both" && aiAutomationState.casinoTextAlertsEnabled;
    if (!wantSports && !wantCasino) {
      return {
        ok: false,
        error: "Both Sports and Casino text popup alerts are disabled in AI Automation settings.",
        notifications: [],
        pushSent: 0,
        pushFailed: 0
      };
    }
    aiTextPopupsInFlight = true;
    try {
      const { key: apiKey } = await resolveGeminiApiKey();
      const freeAiStatus = getFreeAiStatus(Boolean(apiKey));
      if (!freeAiStatus.anyConfigured) {
        return {
          ok: false,
          error: "No AI provider is configured on the server. Add Gemini, Groq, or OpenRouter first.",
          notifications: [],
          pushSent: 0,
          pushFailed: 0
        };
      }
      const feed = await getLiveSportsbookMatches().catch(() => null);
      const now = Date.now();
      const topMatchesSummary = (feed?.matches || []).filter((m) => isFreshSportsbookMatch(m, now)).slice(0, 6).map((m) => `${m.homeTeam} vs ${m.awayTeam} (${m.league}, ${m.startTimeLabel || m.kickoff})`).join("; ");
      const limits = sasaPayStore.getSettings().limits;
      const gamesList = CASINO_GAMES.slice(0, 10).map((g) => g.title).join(", ");
      const { dateKey } = getNairobiDateAndHour(now);
      const promptContext = `Generate crisp, text-only SwariBet popup notifications for ${dateKey} EAT. NO images, NO image links, NO hashtags, NO emojis required \u2014 just pure urgent betting/casino alert copy.
Live Sports highlights: ${topMatchesSummary || "Premier League, Champions League, EFL & top football matches + Midweek/Mega Jackpots"}.
Casino & Crash games: ${gamesList}. Min deposit KES ${limits.minDeposit}, instant M-Pesa payouts.${params.customTopic ? `
Admin focus topic: ${params.customTopic}` : ""}`;
      const aiRes = await generateFreeAiText({
        geminiApiKey: apiKey,
        prompt: promptContext,
        systemInstruction: 'You write crisp TEXT-ONLY popup alerts for SwariBet Kenya (18+ play responsibly, never promise guaranteed wins, never include image URLs or HTML). Return valid JSON with exact keys: sportsTitle (<= 58 chars), sportsBody (<= 165 chars), sportsUrl (one of ["/","/live","/jackpot"]), casinoTitle (<= 58 chars), casinoBody (<= 165 chars), casinoUrl (one of ["/aviator","/casino","/casino/play/spribe/aviator"]).',
        requireJson: true,
        jsonSchema: {
          type: "object",
          properties: {
            sportsTitle: { type: "string" },
            sportsBody: { type: "string" },
            sportsUrl: { type: "string" },
            casinoTitle: { type: "string" },
            casinoBody: { type: "string" },
            casinoUrl: { type: "string" }
          },
          required: ["sportsTitle", "sportsBody", "sportsUrl", "casinoTitle", "casinoBody", "casinoUrl"]
        },
        maxTokens: 420
      });
      if (!aiRes.ok) {
        throw new Error(aiRes.error || "AI text popup generation failed.");
      }
      const parsed = JSON.parse(aiRes.text || "{}");
      const allowedSportsUrls = /* @__PURE__ */ new Set(["/", "/live", "/jackpot"]);
      const allowedCasinoUrls = /* @__PURE__ */ new Set(["/aviator", "/casino", "/casino/play/spribe/aviator"]);
      const created = [];
      let sportsNotif;
      let casinoNotif;
      if (wantSports) {
        const rawUrl = String(parsed.sportsUrl || "/").trim();
        sportsNotif = {
          id: `notif_ai_sports_${Date.now()}_${crypto7.randomBytes(2).toString("hex")}`,
          title: String(parsed.sportsTitle || "Live Sportsbook Odds & Tonight Picks").trim().slice(0, 72),
          body: String(parsed.sportsBody || "Check fresh EAT match odds and multibet markets on SwariBet now.").trim().slice(0, 195),
          url: allowedSportsUrls.has(rawUrl) ? rawUrl : "/",
          playSound: true,
          variant: "alert",
          textOnly: true,
          category: "sports",
          createdAtIso: (/* @__PURE__ */ new Date()).toISOString()
        };
        created.push(sportsNotif);
      }
      if (wantCasino) {
        const rawUrl = String(parsed.casinoUrl || "/aviator").trim();
        casinoNotif = {
          id: `notif_ai_casino_${Date.now() + 1}_${crypto7.randomBytes(2).toString("hex")}`,
          title: String(parsed.casinoTitle || "Aviator & Casino Crash Rounds Live").trim().slice(0, 72),
          body: String(parsed.casinoBody || "Jump into Aviator, Crash & high-payout slots with instant M-Pesa payouts.").trim().slice(0, 195),
          url: allowedCasinoUrls.has(rawUrl) ? rawUrl : "/aviator",
          playSound: true,
          variant: "alert",
          textOnly: true,
          category: "casino",
          createdAtIso: new Date(Date.now() + 1).toISOString()
        };
        created.push(casinoNotif);
      }
      for (const item of [...created].reverse()) {
        recentBroadcastNotifications.unshift(item);
      }
      if (recentBroadcastNotifications.length > 50) {
        recentBroadcastNotifications.length = 50;
      }
      persistNotificationsInboxSync();
      for (const item of created) {
        broadcastRealtimeEvent("notification", item);
      }
      let pushSent = 0;
      let pushFailed = 0;
      if (params.sendWebPush !== false) {
        for (const item of created) {
          const pushRes = await sendPushNotification({
            eventId: item.id,
            category: "announcements",
            title: item.title,
            body: item.body,
            url: item.url,
            targetType: "all",
            textOnly: true,
            createdBy: params.actorEmail || "system:ai-text-popups"
          }).catch(() => ({ sentCount: 0, failureCount: 0 }));
          pushSent += pushRes.sentCount || 0;
          pushFailed += pushRes.failureCount || 0;
        }
      }
      aiAutomationState.lastAutoPopupAtMs = Date.now();
      const summaryTitle = sportsNotif && casinoNotif ? `Sports + Casino Text Popups (${sportsNotif.title.slice(0, 26)}...)` : (sportsNotif || casinoNotif)?.title || "Text Popup Alert";
      const log = recordAiAutomationLog({
        mode: "text_popups",
        status: pushFailed > 0 ? "partial" : "ok",
        postTitle: summaryTitle,
        pushTitle: summaryTitle,
        pushSent,
        pushFailed,
        emailSent: 0,
        emailFailed: 0,
        note: `Text-only popups sent (${created.map((c) => c.category).join(" + ")}) \xB7 Push ${pushSent} sent / ${pushFailed} failed${aiRes.provider ? ` \xB7 AI: ${aiRes.provider}` : ""}`,
        actor: params.actorEmail || "system:ai-text-popups"
      });
      return {
        ok: true,
        notifications: created,
        sportsNotification: sportsNotif,
        casinoNotification: casinoNotif,
        pushSent,
        pushFailed,
        log
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "AI text popup generation failed.";
      const log = recordAiAutomationLog({
        mode: "text_popups",
        status: "error",
        postTitle: "AI Text Popups Failed",
        pushTitle: "",
        pushSent: 0,
        pushFailed: 0,
        emailSent: 0,
        emailFailed: 0,
        note: errMsg.slice(0, 220),
        actor: params.actorEmail || "system:ai-text-popups"
      });
      return {
        ok: false,
        error: errMsg,
        notifications: [],
        pushSent: 0,
        pushFailed: 0,
        log
      };
    } finally {
      aiTextPopupsInFlight = false;
    }
  }
  app.get("/api/admin/ai-automation/status", requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const gmail = getGmailConfigStatus();
    const audience = await collectAutomationAudience("all");
    const { key: geminiKey } = await resolveGeminiApiKey();
    const eatNow = getNairobiDateAndHour();
    const pushCfg = await getPushConfig();
    res.json({
      ok: true,
      settings: {
        enabled: aiAutomationState.enabled,
        dailyAutoPostEnabled: aiAutomationState.dailyAutoPostEnabled,
        dailyPushEnabled: aiAutomationState.dailyPushEnabled,
        dailyNewClientsPushEnabled: aiAutomationState.dailyNewClientsPushEnabled,
        newDevicePushEnabled: aiAutomationState.newDevicePushEnabled,
        gmailEnabled: aiAutomationState.gmailEnabled,
        autoTextPopupsEnabled: aiAutomationState.autoTextPopupsEnabled,
        sportsTextAlertsEnabled: aiAutomationState.sportsTextAlertsEnabled,
        casinoTextAlertsEnabled: aiAutomationState.casinoTextAlertsEnabled,
        autoPopupIntervalMinutes: aiAutomationState.autoPopupIntervalMinutes,
        lastAutoPopupAtMs: aiAutomationState.lastAutoPopupAtMs,
        dailyScheduleHourEat: aiAutomationState.dailyScheduleHourEat,
        lastDailyRunEatDate: aiAutomationState.lastDailyRunEatDate,
        lastNewClientRunEatDate: aiAutomationState.lastNewClientRunEatDate
      },
      gmail,
      geminiConfigured: Boolean(geminiKey),
      freeAi: getFreeAiStatus(Boolean(geminiKey)),
      envStatus: {
        gmailUser: Boolean(getGmailCredentials().user),
        gmailAppPassword: Boolean(getGmailCredentials().pass),
        vapidPublicKey: Boolean(pushCfg.vapidPublicKey),
        firebaseServiceAccount: Boolean(getServiceAccountStatus().configured)
      },
      audience: {
        totalPlayers: audience.uids.length,
        deliverableEmails: audience.totalEmailCount,
        newClients72h: audience.newClientCount
      },
      eatNow,
      logs: aiAutomationState.logs.slice(0, 25)
    });
  });
  app.get("/api/admin/ai-providers/status", requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const { key: geminiKey } = await resolveGeminiApiKey();
    res.json({ ok: true, freeAi: getFreeAiStatus(Boolean(geminiKey)) });
  });
  app.post("/api/admin/ai-providers/save", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const body = req.body || {};
    const pick = (k) => typeof body[k] === "string" ? body[k] : void 0;
    const saved = saveFreeAiConfig({
      groqApiKey: pick("groqApiKey"),
      groqModel: pick("groqModel"),
      openrouterApiKey: pick("openrouterApiKey"),
      openrouterModel: pick("openrouterModel")
    });
    if (!saved.ok) {
      res.status(400).json({ ok: false, error: saved.error });
      return;
    }
    const { key: geminiKey } = await resolveGeminiApiKey();
    res.json({ ok: true, updated: saved.updated, freeAi: getFreeAiStatus(Boolean(geminiKey)) });
  });
  app.delete("/api/admin/ai-providers/:provider", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const p = String(req.params.provider || "").toLowerCase();
    if (p !== "groq" && p !== "openrouter") {
      res.status(400).json({ ok: false, error: "Unknown AI provider." });
      return;
    }
    clearFreeAiProvider(p);
    const { key: geminiKey } = await resolveGeminiApiKey();
    res.json({ ok: true, cleared: p, freeAi: getFreeAiStatus(Boolean(geminiKey)) });
  });
  app.post("/api/admin/ai-providers/test", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const requested = typeof req.body?.provider === "string" ? req.body.provider.trim() : "";
    const allowed = /* @__PURE__ */ new Set([
      "gemini-3.5-flash-lite",
      "groq",
      "openrouter"
    ]);
    const onlyProvider = allowed.has(requested) ? requested : void 0;
    const { key: geminiKey } = await resolveGeminiApiKey();
    const result = await generateFreeAiText({
      geminiApiKey: geminiKey,
      prompt: "Reply with OK",
      maxTokens: 32,
      onlyProvider
    });
    if (!result.ok) {
      res.status(502).json({ ok: false, error: result.error, attempts: result.attempts });
      return;
    }
    res.json({
      ok: true,
      provider: result.provider,
      model: result.model,
      reply: result.text.slice(0, 80),
      attempts: result.attempts
    });
  });
  app.put("/api/admin/ai-automation/settings", requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const body = req.body || {};
    if (typeof body.enabled === "boolean") aiAutomationState.enabled = body.enabled;
    if (typeof body.dailyAutoPostEnabled === "boolean") aiAutomationState.dailyAutoPostEnabled = body.dailyAutoPostEnabled;
    if (typeof body.dailyPushEnabled === "boolean") aiAutomationState.dailyPushEnabled = body.dailyPushEnabled;
    if (typeof body.dailyNewClientsPushEnabled === "boolean") aiAutomationState.dailyNewClientsPushEnabled = body.dailyNewClientsPushEnabled;
    if (typeof body.newDevicePushEnabled === "boolean") aiAutomationState.newDevicePushEnabled = body.newDevicePushEnabled;
    if (typeof body.gmailEnabled === "boolean") aiAutomationState.gmailEnabled = body.gmailEnabled;
    if (typeof body.autoTextPopupsEnabled === "boolean") aiAutomationState.autoTextPopupsEnabled = body.autoTextPopupsEnabled;
    if (typeof body.sportsTextAlertsEnabled === "boolean") aiAutomationState.sportsTextAlertsEnabled = body.sportsTextAlertsEnabled;
    if (typeof body.casinoTextAlertsEnabled === "boolean") aiAutomationState.casinoTextAlertsEnabled = body.casinoTextAlertsEnabled;
    if (body.autoPopupIntervalMinutes !== void 0 && Number.isFinite(Number(body.autoPopupIntervalMinutes))) {
      aiAutomationState.autoPopupIntervalMinutes = Math.max(15, Math.min(1440, Math.round(Number(body.autoPopupIntervalMinutes))));
    }
    if (body.dailyScheduleHourEat !== void 0 && Number.isFinite(Number(body.dailyScheduleHourEat))) {
      aiAutomationState.dailyScheduleHourEat = Math.max(0, Math.min(23, Math.round(Number(body.dailyScheduleHourEat))));
    }
    persistAiAutomationSync();
    res.json({
      ok: true,
      settings: {
        enabled: aiAutomationState.enabled,
        dailyAutoPostEnabled: aiAutomationState.dailyAutoPostEnabled,
        dailyPushEnabled: aiAutomationState.dailyPushEnabled,
        dailyNewClientsPushEnabled: aiAutomationState.dailyNewClientsPushEnabled,
        newDevicePushEnabled: aiAutomationState.newDevicePushEnabled,
        gmailEnabled: aiAutomationState.gmailEnabled,
        autoTextPopupsEnabled: aiAutomationState.autoTextPopupsEnabled,
        sportsTextAlertsEnabled: aiAutomationState.sportsTextAlertsEnabled,
        casinoTextAlertsEnabled: aiAutomationState.casinoTextAlertsEnabled,
        autoPopupIntervalMinutes: aiAutomationState.autoPopupIntervalMinutes,
        lastAutoPopupAtMs: aiAutomationState.lastAutoPopupAtMs,
        dailyScheduleHourEat: aiAutomationState.dailyScheduleHourEat,
        lastDailyRunEatDate: aiAutomationState.lastDailyRunEatDate,
        lastNewClientRunEatDate: aiAutomationState.lastNewClientRunEatDate
      }
    });
  });
  app.post("/api/admin/ai-automation/run-now", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const authUser = req.authUser;
    const rawMode = String(req.body?.mode || "manual").trim().toLowerCase();
    const mode = rawMode === "new_clients" ? "new_clients" : rawMode === "daily" ? "daily" : "manual";
    const customTopic = typeof req.body?.topic === "string" ? req.body.topic.trim().slice(0, 260) : void 0;
    const publishAdvert = req.body?.publishAdvert !== false && mode !== "new_clients";
    const result = await runAiAutoPostAndPublish({
      mode,
      customTopic,
      actorEmail: authUser.email || authUser.uid,
      publishAdvert
    });
    if (!result.ok) {
      res.status(result.error?.includes("already in progress") ? 409 : 502).json(result);
      return;
    }
    res.json(result);
  });
  app.post("/api/admin/ai-automation/run-text-popups", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const authUser = req.authUser;
    const rawScope = String(req.body?.scope || "both").trim().toLowerCase();
    const scope = rawScope === "sports" ? "sports" : rawScope === "casino" ? "casino" : "both";
    const customTopic = typeof req.body?.topic === "string" ? req.body.topic.trim().slice(0, 260) : void 0;
    const sendWebPush = req.body?.sendWebPush !== false;
    const result = await runAiTextOnlyPopups({
      scope,
      customTopic,
      actorEmail: authUser.email || authUser.uid,
      sendWebPush
    });
    if (!result.ok) {
      res.status(result.error?.includes("already running") ? 409 : 400).json(result);
      return;
    }
    res.json(result);
  });
  app.post("/api/admin/ai-automation/test-email", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const authUser = req.authUser;
    const targetEmail = String(req.body?.to || authUser.email || "").trim();
    if (!isDeliverablePlayerEmail(targetEmail)) {
      res.status(400).json({ ok: false, error: "Enter a valid destination email address." });
      return;
    }
    const result = await sendSwariBetEmail({
      to: targetEmail,
      subject: "SwariBet Gmail Alerts Active",
      headline: "SwariBet Gmail Delivery Confirmed",
      body: "Your SwariBet server Gmail alert system is active. Daily AI match highlights, new client welcomes, and new device security alerts will deliver automatically.",
      ctaLabel: "Open SwariBet",
      ctaUrl: "/",
      badge: "GMAIL VERIFIED"
    });
    if (!result.ok) {
      res.status(502).json(result);
      return;
    }
    res.json({ ok: true, to: targetEmail, messageId: result.messageId });
  });
  app.post("/api/admin/ai-automation/integrations", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const body = req.body || {};
      const gmailUser = typeof body.gmailUser === "string" ? body.gmailUser.trim() : void 0;
      const gmailAppPassword = typeof body.gmailAppPassword === "string" ? body.gmailAppPassword.trim() : void 0;
      const vapidPublicKey = typeof body.vapidPublicKey === "string" ? body.vapidPublicKey.trim() : void 0;
      const serviceAccountJson = typeof body.serviceAccountJson === "string" ? body.serviceAccountJson.trim() : void 0;
      const updated = [];
      if (gmailUser && gmailUser.length > 0 || gmailAppPassword && gmailAppPassword.length > 0) {
        const gRes = saveGmailCredentials({
          user: gmailUser || void 0,
          pass: gmailAppPassword || void 0
        });
        if (!gRes.ok) {
          res.status(400).json({ ok: false, error: gRes.error || "Could not save Gmail credentials." });
          return;
        }
        updated.push("Gmail");
      }
      if (vapidPublicKey && vapidPublicKey.length > 0) {
        const pushSaved = await savePushConfig({ vapidPublicKey });
        if (!pushSaved.ok) {
          res.status(400).json({ ok: false, error: `VAPID key error: ${pushSaved.error}` });
          return;
        }
        process.env.FIREBASE_VAPID_KEY = pushSaved.settings.vapidPublicKey;
        process.env.VITE_FIREBASE_VAPID_KEY = pushSaved.settings.vapidPublicKey;
        await saveFirebaseEnvSettings({
          FIREBASE_VAPID_KEY: pushSaved.settings.vapidPublicKey,
          VITE_FIREBASE_VAPID_KEY: pushSaved.settings.vapidPublicKey
        }).catch(() => {
        });
        updated.push("VAPID Key");
      }
      if (serviceAccountJson && serviceAccountJson.length > 0) {
        const saRes = await saveServiceAccountJson(serviceAccountJson, "primary");
        if (!saRes.ok) {
          res.status(400).json({ ok: false, error: `Service Account JSON: ${saRes.error}` });
          return;
        }
        updated.push("Firebase Service Account");
      }
      if (updated.length === 0) {
        res.status(400).json({ ok: false, error: "Enter at least one credential field to save." });
        return;
      }
      const pushCfg = await getPushConfig();
      const gmail = getGmailConfigStatus();
      const creds = getGmailCredentials();
      res.json({
        ok: true,
        updated,
        gmail,
        envStatus: {
          gmailUser: Boolean(creds.user),
          gmailAppPassword: Boolean(creds.pass),
          vapidPublicKey: Boolean(pushCfg.vapidPublicKey),
          firebaseServiceAccount: Boolean(getServiceAccountStatus().configured)
        }
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 140) : "Failed to save integrations."
      });
    }
  });
  app.delete("/api/admin/ai-automation/gmail", requireFirebaseAuth, requireAdminAuth, (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const cleared = clearGmailCredentials();
    const creds = getGmailCredentials();
    res.json({
      ok: true,
      gmail: cleared.status,
      envStatusPartial: {
        gmailUser: Boolean(creds.user),
        gmailAppPassword: Boolean(creds.pass)
      }
    });
  });
  app.get("/api/app-icon.png", async (req, res) => {
    const rawSize = Number(req.query.size || 192);
    const size = Math.min(512, Math.max(48, Number.isFinite(rawSize) ? Math.round(rawSize) : 192));
    const isMaskable = String(req.query.maskable || "") === "1";
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cache-Control", "public, max-age=300");
    try {
      const iconCandidate = String(siteConfig.appLogoUrl || siteConfig.faviconUrl || siteConfig.logoUrl || "").trim();
      if (iconCandidate) {
        const buf = await loadOgImageBuffer(iconCandidate);
        if (buf) {
          if (isMaskable) {
            const innerSize = Math.round(size * 0.72);
            const inner = await sharp(buf).resize(innerSize, innerSize, { fit: "contain", background: { r: 11, g: 17, b: 27, alpha: 0 } }).png().toBuffer();
            const padded = await sharp({
              create: {
                width: size,
                height: size,
                channels: 4,
                background: { r: 11, g: 17, b: 27, alpha: 1 }
              }
            }).composite([{ input: inner, gravity: "center" }]).png().toBuffer();
            res.send(padded);
            return;
          }
          const png = await sharp(buf).resize(size, size, { fit: "cover", position: "centre" }).png().toBuffer();
          res.send(png);
          return;
        }
      }
    } catch {
    }
    try {
      const localLogoPath = path8.resolve(__dirname3, "public", "logo-512x512.png");
      if (fs8.existsSync(localLogoPath)) {
        const rawLogo = fs8.readFileSync(localLogoPath);
        if (isMaskable) {
          const innerSize = Math.round(size * 0.72);
          const inner = await sharp(rawLogo).resize(innerSize, innerSize, { fit: "contain", background: { r: 11, g: 17, b: 27, alpha: 0 } }).png().toBuffer();
          const padded = await sharp({
            create: {
              width: size,
              height: size,
              channels: 4,
              background: { r: 11, g: 17, b: 27, alpha: 1 }
            }
          }).composite([{ input: inner, gravity: "center" }]).png().toBuffer();
          res.send(padded);
          return;
        }
        const png = await sharp(rawLogo).resize(size, size, { fit: "cover", position: "centre" }).png().toBuffer();
        res.send(png);
        return;
      }
    } catch {
    }
    const radius = isMaskable ? 0 : Math.round(size * 0.22);
    const fontSize = Math.round(size * (isMaskable ? 0.44 : 0.56));
    const fallbackSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#10B981"/>
          <stop offset="100%" stop-color="#F97316"/>
        </linearGradient>
      </defs>
      <rect width="${size}" height="${size}" rx="${radius}" ry="${radius}" fill="url(#bg)"/>
      <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#0B111B" font-family="Arial, sans-serif" font-weight="900" font-size="${fontSize}">S</text>
    </svg>`;
    const fallbackPng = await sharp(Buffer.from(fallbackSvg)).png().toBuffer();
    res.send(fallbackPng);
  });
  app.get("/api/app-badge.png", async (req, res) => {
    const rawSize = Number(req.query.size || 96);
    const size = Math.min(256, Math.max(48, Number.isFinite(rawSize) ? Math.round(rawSize) : 96));
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cache-Control", "public, max-age=3600");
    const pad = Math.round(size * 0.08);
    const radius = Math.round(size * 0.24);
    const fontSize = Math.round(size * 0.62);
    const badgeSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <defs>
        <mask id="s-cut">
          <rect width="${size}" height="${size}" fill="#FFFFFF"/>
          <text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" fill="#000000" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="${fontSize}">S</text>
        </mask>
      </defs>
      <rect x="${pad}" y="${pad}" width="${size - pad * 2}" height="${size - pad * 2}" rx="${radius}" ry="${radius}" fill="#FFFFFF" mask="url(#s-cut)"/>
    </svg>`;
    const badgePng = await sharp(Buffer.from(badgeSvg)).png().toBuffer();
    res.send(badgePng);
  });
  setPushIconResolver(() => {
    const rawIcon = String(siteConfig.appLogoUrl || siteConfig.faviconUrl || siteConfig.logoUrl || "").trim();
    const versioned = rawIcon ? appendAssetVersion(rawIcon, siteConfig.updatedAtIso || "") : "";
    if (!versioned) return `${PUSH_DOMAIN}/api/app-icon.png?size=192`;
    if (versioned.startsWith("https://") || versioned.startsWith("http://")) return versioned;
    return `${PUSH_DOMAIN}${versioned.startsWith("/") ? "" : "/"}${versioned}`;
  });
  app.get("/api/push/config", async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const cfg = await getPushConfig();
    res.json({
      ok: true,
      vapidPublicKey: cfg.vapidPublicKey,
      vapidConfigured: Boolean(cfg.vapidPublicKey),
      senderId: PUSH_SENDER_ID,
      projectId: PUSH_PROJECT_ID,
      domain: PUSH_DOMAIN,
      categories: cfg.categories
    });
  });
  app.get("/api/push/my-devices", requireFirebaseAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const authUser = req.authUser;
    const result = await listMyPushDevices(authUser.uid);
    res.json({ ok: true, ...result });
  });
  app.post("/api/push/register", requireFirebaseAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const authUser = req.authUser;
    const result = await registerDeviceToken({
      uid: authUser.uid,
      email: authUser.email,
      displayName: authUser.name,
      token: String(req.body?.token || ""),
      userAgent: String(req.headers["user-agent"] || ""),
      deviceLabel: String(req.body?.deviceLabel || ""),
      preferences: req.body?.preferences
    });
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    if (result.isNewDevice) {
      const firstName = authUser.name ? authUser.name.split(" ")[0] : "Player";
      const deviceTitle = "SwariBet Active on New Device";
      const deviceBody = `Hi ${firstName}, your ${result.deviceLabel} is now connected for live match highlights, odds boosts, and instant M-Pesa payout alerts.`;
      if (aiAutomationState.enabled && aiAutomationState.newDevicePushEnabled) {
        void sendPushNotification({
          eventId: `newdev_${result.tokenHash}`,
          category: "account",
          title: deviceTitle,
          body: deviceBody,
          url: "/",
          targetType: "single",
          targetUids: [authUser.uid],
          createdBy: "system:new-device-alert"
        }).then((pushRes) => {
          recordAiAutomationLog({
            mode: "new_device",
            status: pushRes.sentCount > 0 ? "ok" : "partial",
            postTitle: `New Device: ${result.deviceLabel}`,
            pushTitle: deviceTitle,
            pushSent: pushRes.sentCount,
            pushFailed: pushRes.failureCount,
            emailSent: 0,
            emailFailed: 0,
            note: `Triggered on new device registration (${result.platform}) for ${authUser.email || authUser.uid}`,
            actor: "system:new-device-alert"
          });
        }).catch(() => {
        });
      }
      if (aiAutomationState.enabled && aiAutomationState.gmailEnabled && isDeliverablePlayerEmail(authUser.email) && getGmailConfigStatus().configured) {
        void sendSwariBetEmail({
          to: authUser.email,
          subject: "SwariBet Active on Your New Device",
          headline: deviceTitle,
          body: `${deviceBody}

If you did not sign in on this ${result.deviceLabel}, please secure your account immediately.`,
          ctaLabel: "Open SwariBet",
          ctaUrl: "/",
          badge: "NEW DEVICE ALERT"
        }).catch(() => {
        });
      }
    }
    res.json(result);
  });
  app.post("/api/push/unsubscribe", requireFirebaseAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const authUser = req.authUser;
    const result = await unregisterDeviceToken({
      uid: authUser.uid,
      token: req.body?.token ? String(req.body.token) : void 0,
      tokenHash: req.body?.tokenHash ? String(req.body.tokenHash) : void 0
    });
    if (!result.ok) {
      res.status(result.error?.startsWith("Forbidden") ? 403 : 400).json(result);
      return;
    }
    res.json(result);
  });
  app.put("/api/push/preferences", requireFirebaseAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const authUser = req.authUser;
    const result = await updateDevicePreferences({
      uid: authUser.uid,
      token: req.body?.token ? String(req.body.token) : void 0,
      tokenHash: req.body?.tokenHash ? String(req.body.tokenHash) : void 0,
      enabled: req.body?.enabled !== void 0 ? Boolean(req.body.enabled) : void 0,
      preferences: req.body?.preferences
    });
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });
  app.post("/api/push/test-self", requireFirebaseAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const authUser = req.authUser;
    const record = await sendPushNotification({
      category: "account",
      title: "SwariBet Push Test",
      body: "Firebase Cloud Messaging HTTP v1 delivered this test alert to your device.",
      url: "/profile",
      targetType: "test",
      targetUids: [authUser.uid],
      createdBy: authUser.email || authUser.uid,
      skipPreferenceCheckForTest: true,
      skipIdempotency: true
    });
    res.json({ ok: true, record });
  });
  app.post("/api/push/events/bet-status", requireFirebaseAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const authUser = req.authUser;
    const betId = String(req.body?.betId || "").trim().slice(0, 80);
    const result = await sendVerifiedBetStatusNotification({
      uid: authUser.uid,
      betId
    });
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });
  app.get("/api/admin/push/overview", requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const overview = await getAdminPushOverview();
    res.json({ ok: true, ...overview });
  });
  app.put("/api/admin/push/config", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const result = await savePushConfig({
      vapidPublicKey: req.body?.vapidPublicKey !== void 0 ? String(req.body.vapidPublicKey) : void 0,
      categories: req.body?.categories
    });
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });
  app.post("/api/admin/push/send", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const authUser = req.authUser;
    const rawTarget = String(req.body?.targetType || "all").toLowerCase();
    const targetType = rawTarget === "selected" ? "selected" : rawTarget === "test" ? "test" : "all";
    const rawUids = Array.isArray(req.body?.targetUids) ? req.body.targetUids.map((u) => String(u || "").trim()).filter(Boolean) : [];
    const targetUids = targetType === "test" && rawUids.length === 0 ? [authUser.uid] : rawUids;
    if (targetType === "selected" && targetUids.length === 0) {
      res.status(400).json({ ok: false, error: "Select at least one opted-in customer." });
      return;
    }
    const title = String(req.body?.title || "").trim();
    const body = String(req.body?.body || "").trim();
    if (!title || !body) {
      res.status(400).json({ ok: false, error: "Notification title and message are required." });
      return;
    }
    const record = await sendPushNotification({
      eventId: req.body?.eventId ? String(req.body.eventId) : void 0,
      category: normalizeCategory(req.body?.category || "announcements"),
      title,
      body,
      url: String(req.body?.url || "/"),
      targetType,
      targetUids,
      createdBy: authUser.email || authUser.uid,
      skipPreferenceCheckForTest: targetType === "test",
      skipIdempotency: targetType === "test" && !req.body?.eventId
    });
    res.json({ ok: true, record });
  });
  app.post("/api/site-config/slides", requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const title = String(req.body?.title || "").trim().slice(0, 110);
    const imageUrl = sanitizeMediaUrl(req.body?.imageUrl);
    if (!title || !imageUrl) {
      res.status(400).json({ ok: false, error: "Title and valid poster media URL are required." });
      return;
    }
    const slide = {
      id: `slide_${Date.now()}_${crypto7.randomBytes(3).toString("hex")}`,
      kicker: String(req.body?.kicker || "Promo").trim().slice(0, 40),
      title,
      subtitle: String(req.body?.subtitle || "").trim().slice(0, 220),
      imageUrl,
      mediaType: inferMediaType(imageUrl, req.body?.mediaType),
      ctaLabel: String(req.body?.ctaLabel || "Play Now").trim().slice(0, 40),
      target: String(req.body?.target || "sports").trim().slice(0, 40),
      active: req.body?.active !== false,
      createdAtIso: (/* @__PURE__ */ new Date()).toISOString()
    };
    siteConfig.slides = [slide, ...siteConfig.slides].slice(0, 20);
    persistSiteConfigSync();
    res.json({ ok: true, config: siteConfig, slide });
  });
  app.patch("/api/site-config/slides/:id", requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const id = String(req.params.id || "").trim();
    const targetSlide = siteConfig.slides.find((s) => s.id === id);
    if (!targetSlide) {
      res.status(404).json({ ok: false, error: "Slide not found." });
      return;
    }
    if (typeof req.body?.active === "boolean") targetSlide.active = req.body.active;
    if (typeof req.body?.title === "string" && req.body.title.trim()) {
      targetSlide.title = req.body.title.trim().slice(0, 110);
    }
    if (typeof req.body?.subtitle === "string") {
      targetSlide.subtitle = req.body.subtitle.trim().slice(0, 220);
    }
    persistSiteConfigSync();
    res.json({ ok: true, config: siteConfig });
  });
  app.delete("/api/site-config/slides/:id", requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const id = String(req.params.id || "").trim();
    siteConfig.slides = siteConfig.slides.filter((s) => s.id !== id);
    persistSiteConfigSync();
    res.json({ ok: true, config: siteConfig });
  });
  app.post("/api/site-config/adverts", requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const title = String(req.body?.title || "").trim().slice(0, 100);
    const imageUrl = sanitizeMediaUrl(req.body?.imageUrl);
    if (!title || !imageUrl) {
      res.status(400).json({ ok: false, error: "Title and valid advert media URL are required." });
      return;
    }
    const advert = {
      id: `adv_${Date.now()}_${crypto7.randomBytes(3).toString("hex")}`,
      badge: String(req.body?.badge || "Featured").trim().slice(0, 30),
      title,
      subtitle: String(req.body?.subtitle || "").trim().slice(0, 200),
      imageUrl,
      mediaType: inferMediaType(imageUrl, req.body?.mediaType),
      ctaLabel: String(req.body?.ctaLabel || "Play Now").trim().slice(0, 36),
      target: String(req.body?.target || "sports").trim().slice(0, 40),
      active: req.body?.active !== false,
      createdAtIso: (/* @__PURE__ */ new Date()).toISOString()
    };
    siteConfig.adverts = [advert, ...siteConfig.adverts].slice(0, 24);
    persistSiteConfigSync();
    res.json({ ok: true, config: siteConfig, advert });
  });
  app.patch("/api/site-config/adverts/:id", requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const id = String(req.params.id || "").trim();
    const item = siteConfig.adverts.find((a) => a.id === id);
    if (!item) {
      res.status(404).json({ ok: false, error: "Advert not found." });
      return;
    }
    if (typeof req.body?.active === "boolean") item.active = req.body.active;
    persistSiteConfigSync();
    res.json({ ok: true, config: siteConfig });
  });
  app.delete("/api/site-config/adverts/:id", requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const id = String(req.params.id || "").trim();
    siteConfig.adverts = siteConfig.adverts.filter((a) => a.id !== id);
    persistSiteConfigSync();
    res.json({ ok: true, config: siteConfig });
  });
  app.post("/api/site-config/flash-adverts", requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const title = String(req.body?.title || "").trim().slice(0, 90);
    const message = String(req.body?.message || "").trim().slice(0, 180);
    const imageUrl = sanitizeMediaUrl(req.body?.imageUrl);
    if (!title) {
      res.status(400).json({ ok: false, error: "Flash advert headline is required." });
      return;
    }
    const durationSeconds = Math.max(3, Math.min(30, Math.round(Number(req.body?.durationSeconds) || 3)));
    const repeatSeconds = Math.max(15, Math.min(86400, Math.round(Number(req.body?.repeatSeconds) || 18e3)));
    const flash = {
      id: `flash_${Date.now()}_${crypto7.randomBytes(3).toString("hex")}`,
      title,
      message,
      imageUrl,
      mediaType: imageUrl ? inferMediaType(imageUrl, req.body?.mediaType) : void 0,
      ctaLabel: String(req.body?.ctaLabel || "Check Promo").trim().slice(0, 32),
      target: String(req.body?.target || "jackpots").trim().slice(0, 40),
      durationSeconds,
      repeatSeconds,
      active: req.body?.active !== false,
      createdAtIso: (/* @__PURE__ */ new Date()).toISOString()
    };
    siteConfig.flashAdverts = [flash, ...siteConfig.flashAdverts].slice(0, 15);
    persistSiteConfigSync();
    res.json({ ok: true, config: siteConfig, flash });
  });
  app.patch("/api/site-config/flash-adverts/:id", requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const id = String(req.params.id || "").trim();
    const item = siteConfig.flashAdverts.find((f) => f.id === id);
    if (!item) {
      res.status(404).json({ ok: false, error: "Flash advert not found." });
      return;
    }
    if (typeof req.body?.active === "boolean") item.active = req.body.active;
    persistSiteConfigSync();
    res.json({ ok: true, config: siteConfig });
  });
  app.delete("/api/site-config/flash-adverts/:id", requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const id = String(req.params.id || "").trim();
    siteConfig.flashAdverts = siteConfig.flashAdverts.filter((f) => f.id !== id);
    persistSiteConfigSync();
    res.json({ ok: true, config: siteConfig });
  });
  const WELCOME_BONUS_MAX_KES = 1e4;
  const WELCOME_BONUS_CASINO_WAGER_KES = 1e4;
  const playersMonitorFile = path8.join(dataDir, "players_monitor.json");
  const playersMonitorStore = /* @__PURE__ */ new Map();
  try {
    if (fs8.existsSync(playersMonitorFile)) {
      const parsed = JSON.parse(fs8.readFileSync(playersMonitorFile, "utf8"));
      if (Array.isArray(parsed)) {
        for (const p of parsed) {
          if (p?.uid) {
            const bal = Math.max(0, Number(p.balance) || 0);
            const fake = Math.max(0, Math.min(bal, Number(p.fakeBalance) || 0));
            const real = Math.max(0, Number((bal - fake).toFixed(2)));
            playersMonitorStore.set(p.uid, {
              ...p,
              balance: bal,
              fakeBalance: fake,
              realBalance: real,
              totalWithdrawn: Math.max(0, Number(p.totalWithdrawn) || 0)
            });
          }
        }
      }
    }
  } catch {
  }
  function persistPlayersMonitorSync() {
    try {
      if (!fs8.existsSync(dataDir)) fs8.mkdirSync(dataDir, { recursive: true });
      fs8.writeFileSync(
        playersMonitorFile,
        JSON.stringify(Array.from(playersMonitorStore.values()).slice(-1e3), null, 2)
      );
    } catch {
    }
  }
  const playersWalletFile = path8.join(dataDir, "players_wallet.json");
  const playersWalletStore = /* @__PURE__ */ new Map();
  function normalizeServerWalletRecord(raw) {
    const balance = Math.max(0, Math.min(5e7, Number(Number(raw.balance || 0).toFixed(2))));
    const fakeBalance = Math.max(0, Math.min(balance, Number(Number(raw.fakeBalance || 0).toFixed(2))));
    const realBalance = Math.max(0, Number((balance - fakeBalance).toFixed(2)));
    const welcomeBonusClaimed = Boolean(raw.welcomeBonusClaimed);
    const welcomeBonusAmount = Math.max(0, Number(Number(raw.welcomeBonusAmount || 0).toFixed(2)));
    const welcomeBonusGrantedAtMs = Math.max(0, Number(raw.welcomeBonusGrantedAtMs) || 0);
    const casinoWagerRequired = welcomeBonusClaimed ? Math.max(0, Number(Number(raw.casinoWagerRequired ?? WELCOME_BONUS_CASINO_WAGER_KES).toFixed(2))) : Math.max(0, Number(Number(raw.casinoWagerRequired || 0).toFixed(2)));
    const casinoWagerProgress = Math.max(0, Number(Number(raw.casinoWagerProgress || 0).toFixed(2)));
    return {
      uid: raw.uid,
      balance,
      fakeBalance,
      realBalance,
      totalDepositedReal: Math.max(0, Number(raw.totalDepositedReal) || 0),
      totalWithdrawnReal: Math.max(0, Number(raw.totalWithdrawnReal) || 0),
      welcomeBonusClaimed,
      welcomeBonusAmount,
      welcomeBonusGrantedAtMs,
      casinoWagerProgress,
      casinoWagerRequired,
      updatedAtMs: Number(raw.updatedAtMs) || 0,
      ledger: Array.isArray(raw.ledger) ? raw.ledger.slice(0, 40) : [],
      appliedOpIds: Array.isArray(raw.appliedOpIds) ? raw.appliedOpIds.slice(0, 160) : [],
      creditedPaymentRefs: Array.isArray(raw.creditedPaymentRefs) ? raw.creditedPaymentRefs.slice(0, 120) : [],
      adminAdjustments: Array.isArray(raw.adminAdjustments) ? raw.adminAdjustments.slice(0, 40) : []
    };
  }
  function buildWelcomeBonusSummary(wallet) {
    const claimed = Boolean(wallet?.welcomeBonusClaimed);
    const amount = Math.max(0, Number(wallet?.welcomeBonusAmount) || 0);
    const wagerRequired = claimed ? Math.max(0, Number(wallet?.casinoWagerRequired) || 0) : 0;
    const wagerProgress = claimed ? Math.max(0, Number(wallet?.casinoWagerProgress) || 0) : 0;
    const remainingWager = wagerRequired > 0 ? Math.max(0, Number((wagerRequired - wagerProgress).toFixed(2))) : 0;
    const withdrawalUnlocked = !claimed || wagerRequired <= 0 || wagerProgress >= wagerRequired;
    const hasPriorDeposits = (wallet?.totalDepositedReal || 0) > 0;
    const eligible = !claimed && !hasPriorDeposits;
    return {
      eligible,
      claimed,
      amount,
      casinoWagerProgress: wagerProgress,
      casinoWagerRequired: wagerRequired,
      remainingWager,
      withdrawalUnlocked
    };
  }
  try {
    if (fs8.existsSync(playersWalletFile)) {
      const parsed = JSON.parse(fs8.readFileSync(playersWalletFile, "utf8"));
      if (Array.isArray(parsed)) {
        for (const w of parsed) {
          if (w?.uid) playersWalletStore.set(w.uid, normalizeServerWalletRecord(w));
        }
      }
    }
  } catch {
  }
  const walletLedger = new WalletLedgerEngine({
    filePath: path8.join(dataDir, "wallet_ledger_v2.json")
  });
  for (const w of playersWalletStore.values()) {
    if (w.realBalance > 0 && !walletLedger.hasEntries(w.uid)) {
      void walletLedger.seedOpeningBalance({
        uid: w.uid,
        balance: w.realBalance
      });
    }
  }
  const getRealBalancesMap = () => {
    const map = /* @__PURE__ */ new Map();
    for (const [uid, w] of playersWalletStore.entries()) {
      map.set(uid, w.realBalance);
    }
    return map;
  };
  function persistPlayersWalletSync() {
    try {
      if (!fs8.existsSync(dataDir)) fs8.mkdirSync(dataDir, { recursive: true });
      const tmp = `${playersWalletFile}.tmp`;
      fs8.writeFileSync(
        tmp,
        JSON.stringify(Array.from(playersWalletStore.values())),
        "utf8"
      );
      fs8.renameSync(tmp, playersWalletFile);
    } catch {
    }
  }
  const adminPayoutsFile = path8.join(dataDir, "admin_payouts.json");
  let adminPayoutsStore = [];
  try {
    if (fs8.existsSync(adminPayoutsFile)) {
      const parsed = JSON.parse(fs8.readFileSync(adminPayoutsFile, "utf8"));
      if (Array.isArray(parsed)) adminPayoutsStore = parsed.slice(0, 500);
    }
  } catch {
    adminPayoutsStore = [];
  }
  function persistAdminPayoutsSync() {
    try {
      if (!fs8.existsSync(dataDir)) fs8.mkdirSync(dataDir, { recursive: true });
      fs8.writeFileSync(adminPayoutsFile, JSON.stringify(adminPayoutsStore.slice(0, 500), null, 2));
    } catch {
    }
  }
  function hasRecordedWalletActivity(w) {
    if (!w) return false;
    return (w.balance || 0) > 0 || (w.totalDepositedReal || 0) > 0 || (w.totalWithdrawnReal || 0) > 0 || Array.isArray(w.ledger) && w.ledger.length > 0 || Array.isArray(w.appliedOpIds) && w.appliedOpIds.length > 0 || Array.isArray(w.creditedPaymentRefs) && w.creditedPaymentRefs.length > 0 || Array.isArray(w.adminAdjustments) && w.adminAdjustments.length > 0;
  }
  const walletFirestoreMirrorChains = /* @__PURE__ */ new Map();
  function mirrorWalletToFirestoreBestEffort(uid, wallet) {
    if (!uid) return;
    const prevChain = walletFirestoreMirrorChains.get(uid) || Promise.resolve();
    const nextChain = prevChain.catch(() => {
    }).then(async () => {
      const latest = playersWalletStore.get(uid) || wallet;
      const iso = new Date(latest.updatedAtMs || Date.now()).toISOString();
      await Promise.allSettled([
        mirrorAdminDocSet("users", uid, {
          balance: latest.balance,
          realBalance: latest.realBalance,
          fakeBalance: latest.fakeBalance
        }),
        mirrorAdminDocSet("playerSummaries", uid, {
          uid,
          balance: latest.balance,
          realBalance: latest.realBalance,
          fakeBalance: latest.fakeBalance,
          totalDeposited: latest.totalDepositedReal,
          totalWithdrawn: latest.totalWithdrawnReal,
          updatedAtIso: iso
        })
      ]);
    }).catch(() => {
    });
    walletFirestoreMirrorChains.set(uid, nextChain);
  }
  const durableWalletStepChains = /* @__PURE__ */ new Map();
  function enqueueDurableWalletStep(uid, task) {
    if (!uid) return;
    const prevChain = durableWalletStepChains.get(uid) || Promise.resolve();
    const nextChain = prevChain.catch(() => {
    }).then(async () => {
      const ready = await durableWallet.isAvailable();
      if (!ready) return;
      await task();
    }).catch((err) => {
      console.error(
        `[durable-wallet] step write failed uid=${uid}:`,
        err instanceof Error ? err.message : String(err)
      );
    });
    durableWalletStepChains.set(uid, nextChain);
  }
  function mapDurableLedgerToUiItems(entries) {
    return entries.slice(0, 40).map((e) => {
      const beforeTotal = centsToMajor(e.balanceBefore);
      const afterTotal = centsToMajor(e.balanceAfter);
      const rawDelta = e.direction === "debit" ? -centsToMajor(e.amount) : e.direction === "credit" ? centsToMajor(e.amount) : 0;
      const ms = Date.parse(e.createdAt || "") || Date.now();
      return {
        id: e.transactionId,
        label: String(e.description || e.type).slice(0, 140),
        before: beforeTotal,
        delta: rawDelta,
        after: afterTotal,
        timestamp: new Date(ms).toTimeString().slice(0, 5),
        createdAtMs: ms,
        status: e.status === "pending" ? "pending" : "synced"
      };
    });
  }
  async function hydrateServerWalletFromFirestoreIfUninitialized(uid) {
    const existing = playersWalletStore.get(uid);
    if (existing && (hasRecordedWalletActivity(existing) || existing.updatedAtMs > 0)) {
      return existing;
    }
    try {
      const primaryReady = await durableWallet.isAvailable();
      if (primaryReady) {
        const acctRes = await durableWallet.getAccount(uid);
        if (acctRes.ok && acctRes.account && acctRes.account.accountVersion > 0) {
          const acct = acctRes.account;
          const availMajor = centsToMajor(acct.availableBalance);
          const fakeMajor = centsToMajor(acct.fakeBalance);
          const totalMajor = Number((availMajor + fakeMajor).toFixed(2));
          const updatedAtMs = Date.parse(acct.updatedAt || "") || Date.now();
          let hydratedLedger = [];
          try {
            const ledRes = await durableWallet.listLedger(uid, 40);
            if (ledRes.ok && Array.isArray(ledRes.entries)) {
              hydratedLedger = mapDurableLedgerToUiItems(ledRes.entries);
            }
          } catch {
          }
          const seeded = normalizeServerWalletRecord({
            uid,
            balance: totalMajor,
            fakeBalance: fakeMajor,
            totalDepositedReal: centsToMajor(acct.totalDeposits),
            totalWithdrawnReal: centsToMajor(acct.totalWithdrawals),
            welcomeBonusClaimed: Boolean(acct.welcomeBonusClaimed),
            welcomeBonusAmount: centsToMajor(acct.welcomeBonusAmountCents || 0),
            casinoWagerProgress: centsToMajor(acct.casinoWagerProgressCents || 0),
            casinoWagerRequired: centsToMajor(acct.casinoWagerRequiredCents || 0),
            updatedAtMs,
            ledger: hydratedLedger
          });
          playersWalletStore.set(uid, seeded);
          persistPlayersWalletSync();
          return seeded;
        }
      }
    } catch {
    }
    try {
      const fsUser = await readAdminDoc("users", uid);
      if (fsUser) {
        const fsTotal = Math.max(0, Number(fsUser.balance) || 0);
        const fsFake = Math.max(0, Math.min(fsTotal, Number(fsUser.fakeBalance) || 0));
        const fsReal = fsUser.realBalance !== void 0 && Number.isFinite(Number(fsUser.realBalance)) ? Math.max(0, Math.min(fsTotal, Number(fsUser.realBalance))) : Math.max(0, Number((fsTotal - fsFake).toFixed(2)));
        const seeded = normalizeServerWalletRecord({
          uid,
          balance: Number((fsReal + fsFake).toFixed(2)),
          fakeBalance: Number(fsFake.toFixed(2)),
          totalDepositedReal: existing?.totalDepositedReal ?? 0,
          totalWithdrawnReal: existing?.totalWithdrawnReal ?? 0,
          updatedAtMs: Date.now()
        });
        playersWalletStore.set(uid, seeded);
        persistPlayersWalletSync();
        if (seeded.realBalance > 0) {
          void walletLedger.seedOpeningBalance({
            uid,
            balance: seeded.realBalance,
            actor: "system:firestore_hydration",
            reference: `opening_${uid}`
          });
        }
        return seeded;
      }
    } catch {
    }
    return getOrInitServerWallet(uid);
  }
  function getOrInitServerWallet(uid) {
    const existing = playersWalletStore.get(uid);
    if (existing) return existing;
    const mon = playersMonitorStore.get(uid);
    const hasSeedBalance = (mon?.balance || 0) > 0 || (mon?.totalDeposited || 0) > 0 || (mon?.totalWithdrawn || 0) > 0;
    const created = normalizeServerWalletRecord({
      uid,
      balance: mon?.balance ?? 0,
      fakeBalance: mon?.fakeBalance ?? 0,
      totalDepositedReal: mon?.totalDeposited ?? 0,
      totalWithdrawnReal: mon?.totalWithdrawn ?? 0,
      updatedAtMs: hasSeedBalance ? Date.now() : 0
    });
    playersWalletStore.set(uid, created);
    return created;
  }
  function syncMonitorFromWallet(uid, wallet) {
    const existingMon = playersMonitorStore.get(uid);
    const nextMon = existingMon ? {
      ...existingMon,
      balance: wallet.balance,
      realBalance: wallet.realBalance,
      fakeBalance: wallet.fakeBalance,
      totalDeposited: Math.max(existingMon.totalDeposited || 0, wallet.totalDepositedReal || 0),
      totalWithdrawn: Math.max(existingMon.totalWithdrawn || 0, wallet.totalWithdrawnReal || 0),
      updatedAtIso: (/* @__PURE__ */ new Date()).toISOString()
    } : {
      uid,
      displayName: "SwariBet Player",
      phoneNumber: "",
      balance: wallet.balance,
      realBalance: wallet.realBalance,
      fakeBalance: wallet.fakeBalance,
      openBetsCount: 0,
      totalBetsCount: 0,
      totalStaked: 0,
      totalDeposited: wallet.totalDepositedReal || 0,
      totalWithdrawn: wallet.totalWithdrawnReal || 0,
      recentBets: [],
      updatedAtIso: (/* @__PURE__ */ new Date()).toISOString()
    };
    playersMonitorStore.set(uid, nextMon);
    persistPlayersMonitorSync();
  }
  function applyServerWalletChange(params) {
    const existing = getOrInitServerWallet(params.uid);
    if (existing.appliedOpIds.includes(params.opId)) {
      return existing;
    }
    const beforeTotalCents = toMinorUnits(existing.balance);
    const beforeRealCents = toMinorUnits(existing.realBalance);
    const beforeFakeCents = toMinorUnits(existing.fakeBalance);
    const deltaCents = toMinorUnits(Number(params.delta) || 0);
    if (!Number.isFinite(deltaCents)) {
      return existing;
    }
    let nextRealCents = beforeRealCents;
    let nextFakeCents = beforeFakeCents;
    let realUsedCents = 0;
    if (params.kind === "fake") {
      if (deltaCents < 0 && beforeFakeCents < Math.abs(deltaCents)) {
        return existing;
      }
      nextFakeCents = Math.max(0, Math.min(5e9, beforeFakeCents + deltaCents));
    } else if (params.kind === "real") {
      if (deltaCents < 0 && beforeRealCents < Math.abs(deltaCents)) {
        return existing;
      }
      nextRealCents = Math.max(0, Math.min(5e9, beforeRealCents + deltaCents));
    } else {
      if (deltaCents < 0) {
        const stakeCents = Math.abs(deltaCents);
        if (beforeFakeCents + beforeRealCents < stakeCents) {
          return existing;
        }
        const fakeUsedCents = Math.min(beforeFakeCents, stakeCents);
        realUsedCents = Math.max(0, stakeCents - fakeUsedCents);
        nextFakeCents = beforeFakeCents - fakeUsedCents;
        nextRealCents = beforeRealCents - realUsedCents;
      } else {
        nextRealCents = Math.min(5e9, beforeRealCents + deltaCents);
      }
    }
    const beforeTotal = fromMinorUnits(beforeTotalCents);
    const beforeReal = fromMinorUnits(beforeRealCents);
    const beforeFake = fromMinorUnits(beforeFakeCents);
    const nextReal = fromMinorUnits(nextRealCents);
    const nextFake = fromMinorUnits(nextFakeCents);
    const nextTotalCents = Math.min(5e9, nextRealCents + nextFakeCents);
    const nextTotal = fromMinorUnits(nextTotalCents);
    const actualDelta = fromMinorUnits(nextTotalCents - beforeTotalCents);
    const realDeltaCents = nextRealCents - beforeRealCents;
    const now = Date.now();
    const ledgerItem = {
      id: params.opId,
      label: params.label.slice(0, 140),
      before: beforeTotal,
      delta: actualDelta,
      after: nextTotal,
      timestamp: new Date(now).toTimeString().slice(0, 5),
      createdAtMs: now,
      status: params.status || "synced"
    };
    const nextAdjustments = params.adminAdjustment ? [
      {
        ...params.adminAdjustment,
        beforeTotal,
        afterTotal: nextTotal,
        beforeReal,
        afterReal: nextReal,
        beforeFake,
        afterFake: nextFake
      },
      ...existing.adminAdjustments
    ].slice(0, 40) : existing.adminAdjustments;
    const curBonusClaimed = Boolean(existing.welcomeBonusClaimed);
    const curBonusAmt = Math.max(0, Number(existing.welcomeBonusAmount) || 0);
    const curBonusAt = Math.max(0, Number(existing.welcomeBonusGrantedAtMs) || 0);
    const curWagerReq = Math.max(0, Number(existing.casinoWagerRequired) || 0);
    let nextBonusClaimed = curBonusClaimed;
    let nextBonusAmt = curBonusAmt;
    let nextBonusAt = curBonusAt;
    let nextWagerReq = curWagerReq;
    let nextWagerProgress = Math.max(0, Number(existing.casinoWagerProgress) || 0);
    if (params.welcomeBonusGrant && !curBonusClaimed && params.welcomeBonusGrant.amount > 0) {
      nextBonusClaimed = true;
      nextBonusAmt = Number(params.welcomeBonusGrant.amount.toFixed(2));
      nextBonusAt = now;
      nextWagerReq = Number(params.welcomeBonusGrant.wagerRequired.toFixed(2));
      nextWagerProgress = 0;
    } else if (params.isCasinoWager && deltaCents < 0 && nextBonusClaimed && nextWagerReq > 0 && realUsedCents > 0) {
      nextWagerProgress = Math.min(
        1e8,
        Number((nextWagerProgress + fromMinorUnits(realUsedCents)).toFixed(2))
      );
    } else if (params.isCasinoCancelRefund && deltaCents > 0 && nextBonusClaimed && nextWagerReq > 0) {
      nextWagerProgress = Math.max(
        0,
        Number((nextWagerProgress - fromMinorUnits(deltaCents)).toFixed(2))
      );
    }
    const updated = {
      uid: params.uid,
      balance: nextTotal,
      fakeBalance: nextFake,
      realBalance: nextReal,
      totalDepositedReal: existing.totalDepositedReal + (params.isDeposit && realDeltaCents > 0 ? fromMinorUnits(realDeltaCents) : 0),
      totalWithdrawnReal: existing.totalWithdrawnReal + (params.isWithdrawal && realDeltaCents < 0 ? fromMinorUnits(Math.abs(realDeltaCents)) : 0),
      welcomeBonusClaimed: nextBonusClaimed,
      welcomeBonusAmount: nextBonusAmt,
      welcomeBonusGrantedAtMs: nextBonusAt,
      casinoWagerProgress: nextWagerProgress,
      casinoWagerRequired: nextWagerReq,
      updatedAtMs: Math.max(existing.updatedAtMs, now),
      ledger: [ledgerItem, ...existing.ledger.filter((x) => x.id !== params.opId)].slice(0, 40),
      appliedOpIds: [params.opId, ...existing.appliedOpIds].slice(0, 160),
      creditedPaymentRefs: params.paymentRef ? Array.from(/* @__PURE__ */ new Set([params.paymentRef, ...existing.creditedPaymentRefs])).slice(0, 120) : existing.creditedPaymentRefs,
      adminAdjustments: nextAdjustments
    };
    playersWalletStore.set(params.uid, updated);
    persistPlayersWalletSync();
    syncMonitorFromWallet(params.uid, updated);
    mirrorWalletToFirestoreBestEffort(params.uid, updated);
    broadcastRealtimeEvent("walletUpdate", {
      uid: params.uid,
      balance: updated.balance,
      realBalance: updated.realBalance,
      fakeBalance: updated.fakeBalance,
      welcomeBonus: buildWelcomeBonusSummary(updated),
      updatedAtMs: updated.updatedAtMs
    });
    if (!params.skipLedgerMirror && realDeltaCents !== 0) {
      const ref = params.paymentRef || params.opId;
      if (params.isDeposit && realDeltaCents > 0) {
        void walletLedger.recordVerifiedDeposit({
          uid: params.uid,
          amount: fromMinorUnits(realDeltaCents),
          reference: ref,
          reason: params.label,
          actor: params.adminAdjustment?.adminEmail || "provider:verified"
        });
      } else if (params.isWithdrawal && realDeltaCents < 0) {
        void walletLedger.deductWithdrawal({
          uid: params.uid,
          amount: fromMinorUnits(Math.abs(realDeltaCents)),
          reference: ref,
          reason: params.label,
          actor: params.adminAdjustment?.adminEmail || params.uid
        });
      } else if (params.isRefund && realDeltaCents > 0) {
        void walletLedger.refundBet({
          uid: params.uid,
          amount: fromMinorUnits(realDeltaCents),
          betId: ref,
          reason: params.label,
          actor: params.adminAdjustment?.adminEmail || "system:refund"
        });
      } else if (params.adminAdjustment) {
        void walletLedger.adminAdjust({
          uid: params.uid,
          delta: fromMinorUnits(realDeltaCents),
          reference: ref,
          reason: params.adminAdjustment.note || params.label,
          actor: params.adminAdjustment.adminEmail || "admin",
          idempotencyKey: `admin_adj:${params.opId}`
        });
      } else if (realDeltaCents < 0) {
        void walletLedger.deductBetStake({
          uid: params.uid,
          stake: fromMinorUnits(realUsedCents > 0 ? realUsedCents : Math.abs(realDeltaCents)),
          betId: params.opId,
          reason: params.label,
          actor: params.uid
        });
      } else {
        void walletLedger.settleBetWin({
          uid: params.uid,
          payout: fromMinorUnits(realDeltaCents),
          betId: params.opId,
          reason: params.label,
          actor: "system:settlement"
        });
      }
    }
    const totalStepDeltaCents = nextTotalCents - beforeTotalCents;
    if (!params.isDeposit && !params.skipDurableStep && totalStepDeltaCents !== 0) {
      const stepRef = params.paymentRef || params.opId;
      const stepKind = params.kind === "fake" ? "fake" : "real";
      const stepActor = params.adminAdjustment?.adminEmail || params.uid;
      const stepLabel = String(params.label || "Wallet Transaction").slice(0, 180);
      enqueueDurableWalletStep(params.uid, async () => {
        if (params.adminAdjustment) {
          await durableWallet.adminAdjustWallet({
            uid: params.uid,
            deltaCents: stepKind === "fake" ? nextFakeCents - beforeFakeCents : realDeltaCents,
            kind: stepKind,
            reference: stepRef,
            reason: params.adminAdjustment.note || stepLabel,
            actor: stepActor
          });
        } else if (params.isWithdrawal && realDeltaCents < 0) {
          await durableWallet.adminAdjustWallet({
            uid: params.uid,
            deltaCents: realDeltaCents,
            kind: "real",
            reference: stepRef,
            reason: stepLabel,
            actor: stepActor
          });
        } else if (params.isBonus && realDeltaCents > 0) {
          await durableWallet.adminAdjustWallet({
            uid: params.uid,
            deltaCents: realDeltaCents,
            kind: "real",
            reference: stepRef,
            reason: stepLabel,
            actor: "promo:welcome_bonus"
          });
        } else if ((params.isRefund || params.isCasinoCancelRefund) && realDeltaCents > 0) {
          await durableWallet.adminAdjustWallet({
            uid: params.uid,
            deltaCents: realDeltaCents,
            kind: "real",
            reference: stepRef,
            reason: stepLabel,
            actor: "system:refund"
          });
          if (params.isCasinoCancelRefund) {
            await durableWallet.adjustCasinoWagerProgress({
              uid: params.uid,
              deltaCents: -realDeltaCents,
              reference: stepRef
            });
          }
        } else if (totalStepDeltaCents < 0) {
          await durableWallet.deductBetStake({
            uid: params.uid,
            stakeCents: Math.abs(totalStepDeltaCents),
            betId: params.opId,
            description: stepLabel,
            actor: params.uid,
            consumeFakeFirst: params.kind === "wager",
            isCasinoWager: Boolean(params.isCasinoWager)
          });
        } else if (realDeltaCents > 0) {
          await durableWallet.creditBetWin({
            uid: params.uid,
            payoutCents: realDeltaCents,
            betId: params.opId,
            description: stepLabel,
            actor: "system:settlement"
          });
        }
      });
    }
    return updated;
  }
  onPaymentEntryStatusSeen = (entry) => {
    if (!entry.uid || entry.type !== "deposit") return;
    if (entry.status !== "pending" && entry.status !== "failed") return;
    const amt = Number(entry.amount) || 0;
    void walletLedger.recordNonCompletedDeposit({
      uid: entry.uid,
      amount: amt,
      reference: entry.reference,
      status: entry.status,
      reason: entry.resultDesc || `Deposit ${entry.status} (${entry.provider.toUpperCase()}) \u2014 no funds credited`,
      actor: `provider:${entry.provider}`
    });
  };
  onPaymentEntryFinalized = (entry) => {
    if (!entry.uid || entry.type !== "deposit" || entry.status !== "completed") return;
    if (inFlightDepositCredits.has(entry.reference)) return;
    inFlightDepositCredits.add(entry.reference);
    const walletCreditAmount = Number(
      (entry.creditedAmount !== void 0 && Number.isFinite(entry.creditedAmount) ? entry.creditedAmount : entry.amount).toFixed(2)
    );
    const existing = getOrInitServerWallet(entry.uid);
    const alreadyInServerWallet = existing.creditedPaymentRefs.includes(entry.reference);
    if (!alreadyInServerWallet) {
      const eligibleForFirstBonus = !existing.welcomeBonusClaimed && (existing.totalDepositedReal || 0) <= 0 && walletCreditAmount > 0;
      const welcomeBonus = eligibleForFirstBonus ? Math.min(WELCOME_BONUS_MAX_KES, Number(walletCreditAmount.toFixed(2))) : 0;
      entry.bonusAwarded = welcomeBonus;
      void durableWallet.isAvailable().then((ready) => {
        if (!ready) return;
        return durableWallet.creditVerifiedDeposit({
          uid: entry.uid,
          amountCents: majorToCentsSafe(walletCreditAmount),
          currency: entry.currency || "KES",
          reference: entry.reference,
          receiptNumber: entry.receiptNumber,
          provider: entry.provider,
          description: `Verified ${entry.provider.toUpperCase()} deposit ${entry.receiptNumber || entry.reference}`,
          actor: `provider:${entry.provider}`,
          grantWelcomeBonusUpToCents: majorToCentsSafe(WELCOME_BONUS_MAX_KES),
          casinoWagerRequiredCents: majorToCentsSafe(WELCOME_BONUS_CASINO_WAGER_KES)
        });
      }).catch(() => {
      });
      let updated = applyServerWalletChange({
        uid: entry.uid,
        delta: walletCreditAmount,
        kind: "real",
        label: `Deposit ${entry.receiptNumber || entry.reference} (${entry.provider.toUpperCase()})`,
        opId: `srv_dep_${entry.reference}`,
        status: "synced",
        isDeposit: true,
        paymentRef: entry.reference
      });
      if (welcomeBonus > 0) {
        updated = applyServerWalletChange({
          uid: entry.uid,
          delta: welcomeBonus,
          kind: "real",
          label: `100% First-Time Real Bonus (Play KES ${WELCOME_BONUS_CASINO_WAGER_KES.toLocaleString()} Casino to Withdraw)`,
          opId: `srv_wbon_${entry.reference}`,
          status: "synced",
          isBonus: true,
          welcomeBonusGrant: {
            amount: welcomeBonus,
            wagerRequired: WELCOME_BONUS_CASINO_WAGER_KES
          },
          paymentRef: `wbon_${entry.reference}`,
          skipDurableStep: true
        });
      }
      entry.creditedOnServer = true;
      entry.walletCreditStatus = "credited";
      entry.walletCreditError = void 0;
      broadcastRealtimeEvent("walletUpdate", {
        uid: entry.uid,
        balance: updated.balance,
        realBalance: updated.realBalance,
        fakeBalance: updated.fakeBalance,
        welcomeBonus: buildWelcomeBonusSummary(updated),
        updatedAtMs: updated.updatedAtMs,
        depositConfirmed: true,
        amount: walletCreditAmount,
        bonusAwarded: welcomeBonus,
        currency: entry.currency || "KES",
        reference: entry.receiptNumber || entry.reference
      });
      void sendVerifiedDepositNotification({
        uid: entry.uid,
        reference: entry.reference,
        amount: walletCreditAmount,
        currency: entry.currency || "KES",
        receiptNumber: entry.receiptNumber
      }).catch(() => {
      });
      if (smsConfigStore.autoSmsEnabled && smsConfigStore.smsOnDeposit && entry.phone) {
        void sendConfiguredSms(
          entry.phone,
          `SwariBet: Deposit confirmed! ${entry.currency || "KES"} ${walletCreditAmount.toLocaleString()}${welcomeBonus > 0 ? ` + ${entry.currency || "KES"} ${welcomeBonus.toLocaleString()} 1st-Time Bonus` : ""} credited (Ref ${entry.receiptNumber || entry.reference}).`
        ).catch(() => {
        });
      }
    } else {
      entry.creditedOnServer = true;
    }
    const providerMode = entry.provider === "sasapay" ? "sasapay-live" : entry.provider === "paystack" ? "paystack-live" : entry.provider === "daraja" ? "daraja-live" : "custom-live";
    void creditDepositTransactionAdmin({
      uid: entry.uid,
      reference: entry.reference,
      receiptNumber: entry.receiptNumber,
      amount: walletCreditAmount,
      currency: entry.currency || "KES",
      countryCode: entry.countryCode || "KE",
      phone: entry.phone,
      providerMode,
      checkoutRequestId: entry.providerRef || entry.reference
    }).then(({ creditedCount, lastError }) => {
      if (creditedCount > 0) {
        entry.appliedToFirestore = true;
        entry.walletCreditStatus = "credited";
        entry.walletCreditError = void 0;
      } else {
        entry.appliedToFirestore = false;
        entry.walletCreditStatus = "credited";
        entry.walletCreditError = lastError || "Firestore backup pending \u2014 server wallet credited; will retry automatically.";
      }
      entry.updatedAt = Date.now();
      persistPaymentLedgerSync();
    }).catch((err) => {
      entry.appliedToFirestore = false;
      entry.walletCreditError = err instanceof Error ? err.message : "Firestore deposit backup failed; will retry.";
      entry.updatedAt = Date.now();
      persistPaymentLedgerSync();
    }).finally(() => {
      inFlightDepositCredits.delete(entry.reference);
    });
  };
  app.post("/api/player/sync", requireFirebaseAuth, async (req, res) => {
    const authUser = req.authUser;
    if (isServerAdminEmail(authUser.email)) {
      res.json({ ok: true });
      return;
    }
    const rawRecent = Array.isArray(req.body?.recentBets) ? req.body.recentBets : [];
    const recentBets = rawRecent.slice(0, 6).map((b) => ({
      ticketCode: String(b.ticketCode || "").slice(0, 24),
      type: String(b.type || "single").slice(0, 16),
      stake: Math.max(0, Number(b.stake) || 0),
      potentialWin: Math.max(0, Number(b.potentialWin) || 0),
      status: String(b.status || "open").slice(0, 16),
      placedAt: String(b.placedAt || "").slice(0, 40)
    }));
    await hydrateServerWalletFromFirestoreIfUninitialized(authUser.uid);
    const existingWallet = playersWalletStore.get(authUser.uid);
    const reqBalance = Math.max(0, Number(req.body?.balance) || 0);
    const reqFake = Math.max(0, Math.min(reqBalance, Number(req.body?.fakeBalance) || 0));
    let hasUnappliedServerDeposit = false;
    for (const dep of paymentLedger.values()) {
      if (dep?.uid === authUser.uid && dep.type === "deposit" && dep.status === "completed" && !dep.appliedToFirestore) {
        hasUnappliedServerDeposit = true;
        break;
      }
    }
    const serverWalletIsAuthoritative = Boolean(
      existingWallet && (hasUnappliedServerDeposit || hasRecordedWalletActivity(existingWallet))
    );
    const effectiveBalance = serverWalletIsAuthoritative && existingWallet ? existingWallet.balance : reqBalance;
    const effectiveFake = serverWalletIsAuthoritative && existingWallet ? existingWallet.fakeBalance : reqFake;
    const effectiveReal = Math.max(0, Number((effectiveBalance - effectiveFake).toFixed(2)));
    const prevMon = playersMonitorStore.get(authUser.uid);
    const entry = {
      uid: authUser.uid,
      displayName: String(req.body?.displayName || authUser.name || prevMon?.displayName || "SwariBet Player").trim().slice(0, 60),
      email: authUser.email || prevMon?.email,
      phoneNumber: String(req.body?.phoneNumber || prevMon?.phoneNumber || "").trim().slice(0, 20),
      balance: effectiveBalance,
      realBalance: effectiveReal,
      fakeBalance: effectiveFake,
      openBetsCount: Math.max(0, Math.round(Number(req.body?.openBetsCount) || 0)),
      totalBetsCount: Math.max(0, Math.round(Number(req.body?.totalBetsCount) || 0)),
      totalStaked: Math.max(0, Number(req.body?.totalStaked) || 0),
      totalDeposited: Math.max(prevMon?.totalDeposited || 0, Number(req.body?.totalDeposited) || 0, existingWallet?.totalDepositedReal || 0),
      totalWithdrawn: Math.max(prevMon?.totalWithdrawn || 0, Number(req.body?.totalWithdrawn) || 0, existingWallet?.totalWithdrawnReal || 0),
      recentBets,
      updatedAtIso: (/* @__PURE__ */ new Date()).toISOString()
    };
    playersMonitorStore.set(authUser.uid, entry);
    persistPlayersMonitorSync();
    const isFirstSeen = !aiAutomationState.firstSeenClientMs[authUser.uid];
    if (isFirstSeen) {
      aiAutomationState.firstSeenClientMs[authUser.uid] = Date.now();
      persistAiAutomationSync();
    }
    if (!prevMon && !aiAutomationState.welcomedClientUids[authUser.uid] && aiAutomationState.enabled) {
      aiAutomationState.welcomedClientUids[authUser.uid] = (/* @__PURE__ */ new Date()).toISOString();
      persistAiAutomationSync();
      const firstName = entry.displayName ? entry.displayName.split(" ")[0] : "Champion";
      if (aiAutomationState.gmailEnabled && isDeliverablePlayerEmail(authUser.email) && getGmailConfigStatus().configured) {
        void sendSwariBetEmail({
          to: authUser.email,
          subject: "Welcome to SwariBet \u2014 Tonight\u2019s Live Highlights Await!",
          headline: `Welcome to SwariBet, ${firstName}!`,
          body: `Your SwariBet account is live. Explore tonight's Premier League, EFL, and European football highlights with real-time EAT odds, play Aviator & instant crash games, and enjoy fast M-Pesa deposits & payouts.`,
          ctaLabel: "Explore Tonight\u2019s Games",
          ctaUrl: "/",
          badge: "WELCOME TO SWARIBET"
        }).then((emRes) => {
          recordAiAutomationLog({
            mode: "welcome_client",
            status: emRes.sent ? "ok" : "partial",
            postTitle: `New Client Welcome: ${entry.displayName}`,
            pushTitle: "Welcome to SwariBet",
            pushSent: 0,
            pushFailed: 0,
            emailSent: emRes.sent ? 1 : 0,
            emailFailed: emRes.sent ? 0 : 1,
            note: emRes.sent ? `Welcome Gmail sent to ${authUser.email}` : emRes.error || "Welcome email skipped",
            actor: "system:new-client-welcome"
          });
        }).catch(() => {
        });
      }
    }
    if (!existingWallet) {
      playersWalletStore.set(
        authUser.uid,
        normalizeServerWalletRecord({
          uid: authUser.uid,
          balance: effectiveBalance,
          fakeBalance: effectiveFake,
          totalDepositedReal: entry.totalDeposited,
          totalWithdrawnReal: entry.totalWithdrawn,
          updatedAtMs: Date.now()
        })
      );
      persistPlayersWalletSync();
    }
    res.json({ ok: true });
  });
  app.get("/api/admin/players", requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    const mergedMap = /* @__PURE__ */ new Map();
    const ledgerDeposits = /* @__PURE__ */ new Map();
    const ledgerWithdrawals = /* @__PURE__ */ new Map();
    const seenLedgerRefs = /* @__PURE__ */ new Set();
    for (const dep of paymentLedger.values()) {
      if (!dep?.uid || !dep?.reference || dep.status !== "completed") continue;
      if (seenLedgerRefs.has(dep.reference)) continue;
      seenLedgerRefs.add(dep.reference);
      const effectiveAmt = dep.type === "deposit" && dep.creditedAmount !== void 0 && Number.isFinite(dep.creditedAmount) ? Number(dep.creditedAmount) : Number(dep.amount || 0);
      if (dep.type === "deposit") {
        ledgerDeposits.set(dep.uid, Number(((ledgerDeposits.get(dep.uid) || 0) + effectiveAmt).toFixed(2)));
      } else if (dep.type === "withdraw") {
        ledgerWithdrawals.set(dep.uid, Number(((ledgerWithdrawals.get(dep.uid) || 0) + effectiveAmt).toFixed(2)));
      }
    }
    const toIsoSafe = (val) => {
      if (typeof val === "string" && val.trim()) {
        const ms = Date.parse(val);
        return Number.isFinite(ms) ? new Date(ms).toISOString() : "";
      }
      if (val && typeof val === "object" && "toDate" in val && typeof val.toDate === "function") {
        try {
          return val.toDate().toISOString();
        } catch {
          return "";
        }
      }
      if (typeof val === "number" && Number.isFinite(val)) {
        return new Date(val).toISOString();
      }
      return "";
    };
    const mergePlayer = (incoming) => {
      const uid = String(incoming.uid || "").trim();
      if (!uid) return;
      const prev = mergedMap.get(uid);
      const prevMs = Date.parse(prev?.updatedAtIso || "1970-01-01");
      const incMs = Date.parse(incoming.updatedAtIso || "1970-01-01");
      const incomingHasBalance = incoming.balance !== void 0;
      const incomingIsNewer = incMs > prevMs;
      const prevIsEmpty = !prev || prevMs <= 0;
      const chosenBal = incomingHasBalance && (incomingIsNewer || prevIsEmpty) ? Number(incoming.balance) || 0 : Number(prev?.balance ?? incoming.balance ?? 0) || 0;
      const balance = Math.max(0, Number(chosenBal.toFixed(2)));
      const chosenFake = incomingHasBalance && (incomingIsNewer || prevIsEmpty) ? Number(incoming.fakeBalance ?? prev?.fakeBalance ?? 0) || 0 : Number(prev?.fakeBalance ?? incoming.fakeBalance ?? 0) || 0;
      const fakeBalance = Math.max(0, Math.min(balance, Number(chosenFake.toFixed(2))));
      const realBalance = Math.max(0, Number((balance - fakeBalance).toFixed(2)));
      const updatedAtIso = incomingIsNewer ? incoming.updatedAtIso || (/* @__PURE__ */ new Date()).toISOString() : prev?.updatedAtIso || (/* @__PURE__ */ new Date()).toISOString();
      const incomingName = String(incoming.displayName || "").trim();
      const displayName = incomingName && incomingName !== "SwariBet Player" ? incomingName : prev?.displayName || incomingName || "SwariBet Player";
      const ledgerDep = ledgerDeposits.get(uid) || 0;
      const ledgerWdr = ledgerWithdrawals.get(uid) || 0;
      mergedMap.set(uid, {
        uid,
        displayName,
        email: incoming.email || prev?.email,
        phoneNumber: incoming.phoneNumber || prev?.phoneNumber || "",
        balance,
        realBalance,
        fakeBalance,
        openBetsCount: Math.max(prev?.openBetsCount || 0, Number(incoming.openBetsCount) || 0),
        totalBetsCount: Math.max(prev?.totalBetsCount || 0, Number(incoming.totalBetsCount) || 0),
        totalStaked: Math.max(prev?.totalStaked || 0, Number(incoming.totalStaked) || 0),
        totalDeposited: ledgerDep > 0 ? Math.max(ledgerDep, Number(incoming.totalDeposited) || 0, prev?.totalDeposited || 0) : Math.max(prev?.totalDeposited || 0, Number(incoming.totalDeposited) || 0),
        totalWithdrawn: ledgerWdr > 0 ? Math.max(ledgerWdr, Number(incoming.totalWithdrawn) || 0, prev?.totalWithdrawn || 0) : Math.max(prev?.totalWithdrawn || 0, Number(incoming.totalWithdrawn) || 0),
        recentBets: Array.isArray(incoming.recentBets) && incoming.recentBets.length > 0 ? incoming.recentBets : prev?.recentBets || [],
        updatedAtIso
      });
    };
    const localMonitorCount = playersMonitorStore.size;
    for (const p of playersMonitorStore.values()) {
      mergePlayer(p);
    }
    let firestoreUsersCount = 0;
    let firestoreSummariesCount = 0;
    let authUsersCount = 0;
    try {
      await getPrimaryAdminDb();
      const dbEntries = getAdminDbEntries();
      const seenUserIds = /* @__PURE__ */ new Set();
      const seenSummaryIds = /* @__PURE__ */ new Set();
      for (const entry of dbEntries) {
        const [summarySnap, usersSnap] = await Promise.allSettled([
          entry.db.collection("playerSummaries").limit(500).get(),
          entry.db.collection("users").limit(500).get()
        ]);
        if (summarySnap.status === "fulfilled") {
          for (const docSnap of summarySnap.value.docs) {
            const d = docSnap.data();
            const uid = String(d.uid || docSnap.id);
            seenSummaryIds.add(uid);
            const bal = Number(d.balance) || 0;
            const fake = Math.max(0, Math.min(bal, Number(d.fakeBalance) || 0));
            mergePlayer({
              uid,
              displayName: String(d.displayName || "SwariBet Player"),
              phoneNumber: String(d.phoneNumber || ""),
              balance: bal,
              fakeBalance: fake,
              realBalance: Math.max(0, Number(d.realBalance ?? bal - fake) || 0),
              openBetsCount: Number(d.openBetsCount) || 0,
              totalBetsCount: Number(d.totalBetsCount) || 0,
              totalStaked: Number(d.totalStaked) || 0,
              totalDeposited: Number(d.totalDeposited) || 0,
              totalWithdrawn: Number(d.totalWithdrawn) || 0,
              recentBets: Array.isArray(d.recentBets) ? d.recentBets : [],
              updatedAtIso: toIsoSafe(d.updatedAtIso || d.updatedAt) || (/* @__PURE__ */ new Date(0)).toISOString()
            });
          }
        }
        if (usersSnap.status === "fulfilled") {
          for (const docSnap of usersSnap.value.docs) {
            const d = docSnap.data();
            const uid = String(d.uid || docSnap.id);
            seenUserIds.add(uid);
            const bal = Number(d.balance) || 0;
            const fake = Math.max(0, Math.min(bal, Number(d.fakeBalance) || 0));
            mergePlayer({
              uid,
              displayName: String(d.displayName || "SwariBet Player"),
              email: d.email ? String(d.email) : void 0,
              phoneNumber: String(d.phoneNumber || ""),
              balance: bal,
              fakeBalance: fake,
              realBalance: Math.max(0, Number(d.realBalance ?? bal - fake) || 0),
              updatedAtIso: toIsoSafe(d.updatedAt || d.createdAt) || (/* @__PURE__ */ new Date(0)).toISOString()
            });
          }
        }
      }
      firestoreUsersCount = seenUserIds.size;
      firestoreSummariesCount = seenSummaryIds.size;
    } catch {
    }
    try {
      const adminApp = await getPrimaryAdminApp();
      if (adminApp) {
        const { getAuth } = await import("firebase-admin/auth");
        const listRes = await getAuth(adminApp).listUsers(1e3);
        authUsersCount = listRes.users.length;
        for (const u of listRes.users) {
          if (isServerAdminEmail(u.email)) continue;
          const syntheticPhone = u.email?.endsWith("@phone.swaribet.ke") ? u.email.replace("@phone.swaribet.ke", "") : "";
          mergePlayer({
            uid: u.uid,
            displayName: u.displayName || (syntheticPhone ? `Player ${syntheticPhone.slice(-4)}` : "SwariBet Player"),
            email: u.email || void 0,
            phoneNumber: u.phoneNumber || syntheticPhone || "",
            updatedAtIso: toIsoSafe(u.metadata?.lastSignInTime || u.metadata?.creationTime) || (/* @__PURE__ */ new Date(0)).toISOString()
          });
        }
      }
    } catch {
    }
    for (const w of playersWalletStore.values()) {
      const hasWalletActivity = hasRecordedWalletActivity(w) || w.updatedAtMs > 0;
      const prev = mergedMap.get(w.uid);
      if (prev) {
        const useWalletBalances = hasWalletActivity || prev.balance === 0;
        mergedMap.set(w.uid, {
          ...prev,
          balance: useWalletBalances ? w.balance : prev.balance,
          realBalance: useWalletBalances ? w.realBalance : prev.realBalance,
          fakeBalance: useWalletBalances ? w.fakeBalance : prev.fakeBalance,
          totalDeposited: Math.max(prev.totalDeposited || 0, w.totalDepositedReal || 0, ledgerDeposits.get(w.uid) || 0),
          totalWithdrawn: Math.max(prev.totalWithdrawn || 0, w.totalWithdrawnReal || 0, ledgerWithdrawals.get(w.uid) || 0),
          updatedAtIso: useWalletBalances ? new Date(Math.max(w.updatedAtMs || 0, Date.parse(prev.updatedAtIso || "1970-01-01") || 0) || Date.now()).toISOString() : prev.updatedAtIso
        });
      } else {
        mergedMap.set(w.uid, {
          uid: w.uid,
          displayName: "SwariBet Player",
          phoneNumber: "",
          balance: w.balance,
          realBalance: w.realBalance,
          fakeBalance: w.fakeBalance,
          openBetsCount: 0,
          totalBetsCount: 0,
          totalStaked: 0,
          totalDeposited: Math.max(w.totalDepositedReal || 0, ledgerDeposits.get(w.uid) || 0),
          totalWithdrawn: Math.max(w.totalWithdrawnReal || 0, ledgerWithdrawals.get(w.uid) || 0),
          recentBets: [],
          updatedAtIso: new Date(w.updatedAtMs || Date.now()).toISOString()
        });
      }
    }
    const players = Array.from(mergedMap.values()).filter((p) => !isServerAdminEmail(p.email)).sort((a, b) => (b.updatedAtIso || "").localeCompare(a.updatedAtIso || ""));
    for (const p of players) {
      if (p.uid && !isServerAdminEmail(p.email)) {
        playersMonitorStore.set(p.uid, p);
      }
    }
    res.json({
      ok: true,
      count: players.length,
      totalBalances: Number(players.reduce((acc, p) => acc + p.balance, 0).toFixed(2)),
      totalRealBalances: Number(players.reduce((acc, p) => acc + (p.realBalance ?? p.balance), 0).toFixed(2)),
      totalFakeBalances: Number(players.reduce((acc, p) => acc + (p.fakeBalance ?? 0), 0).toFixed(2)),
      totalDeposited: Number(players.reduce((acc, p) => acc + (p.totalDeposited || 0), 0).toFixed(2)),
      totalWithdrawn: Number(players.reduce((acc, p) => acc + (p.totalWithdrawn || 0), 0).toFixed(2)),
      totalOpenBets: players.reduce((acc, p) => acc + p.openBetsCount, 0),
      sources: {
        firestoreUsers: firestoreUsersCount,
        firestoreSummaries: firestoreSummariesCount,
        authUsers: authUsersCount,
        localMonitor: localMonitorCount,
        credentialSource: getPrimaryCredentialSource()
      },
      players
    });
  });
  app.get("/api/player/wallet", requireFirebaseAuth, (req, res) => {
    const authUser = req.authUser;
    const rec = playersWalletStore.get(authUser.uid) || null;
    res.json({
      ok: true,
      wallet: rec,
      welcomeBonus: buildWelcomeBonusSummary(rec)
    });
  });
  app.get("/api/player/wallet/reconcile", requireFirebaseAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const authUser = req.authUser;
    let wallet = await hydrateServerWalletFromFirestoreIfUninitialized(authUser.uid);
    let authoritative = hasRecordedWalletActivity(wallet);
    try {
      const primaryReady = await durableWallet.isAvailable();
      if (primaryReady) {
        const acctRes = await durableWallet.getAccount(authUser.uid);
        if (acctRes.ok && acctRes.account && acctRes.account.accountVersion > 0) {
          const acct = acctRes.account;
          const dbTotal = Number((centsToMajor(acct.availableBalance) + centsToMajor(acct.fakeBalance)).toFixed(2));
          const dbFake = centsToMajor(acct.fakeBalance);
          const dbUpdatedMs = Date.parse(acct.updatedAt || "") || 0;
          authoritative = true;
          if (dbUpdatedMs >= (wallet.updatedAtMs || 0) || !hasRecordedWalletActivity(wallet)) {
            let dbLedger = wallet.ledger;
            if (dbLedger.length === 0 || dbTotal !== wallet.balance) {
              const ledRes = await durableWallet.listLedger(authUser.uid, 40).catch(() => null);
              if (ledRes?.ok && Array.isArray(ledRes.entries) && ledRes.entries.length > 0) {
                dbLedger = mapDurableLedgerToUiItems(ledRes.entries);
              }
            }
            wallet = normalizeServerWalletRecord({
              ...wallet,
              uid: authUser.uid,
              balance: dbTotal,
              fakeBalance: dbFake,
              totalDepositedReal: Math.max(wallet.totalDepositedReal || 0, centsToMajor(acct.totalDeposits)),
              totalWithdrawnReal: Math.max(wallet.totalWithdrawnReal || 0, centsToMajor(acct.totalWithdrawals)),
              welcomeBonusClaimed: Boolean(wallet.welcomeBonusClaimed || acct.welcomeBonusClaimed),
              welcomeBonusAmount: Math.max(
                wallet.welcomeBonusAmount || 0,
                centsToMajor(acct.welcomeBonusAmountCents || 0)
              ),
              casinoWagerProgress: Math.max(
                wallet.casinoWagerProgress || 0,
                centsToMajor(acct.casinoWagerProgressCents || 0)
              ),
              casinoWagerRequired: Math.max(
                wallet.casinoWagerRequired || 0,
                centsToMajor(acct.casinoWagerRequiredCents || 0)
              ),
              updatedAtMs: Math.max(wallet.updatedAtMs || 0, dbUpdatedMs),
              ledger: dbLedger
            });
            playersWalletStore.set(authUser.uid, wallet);
          }
        }
      }
    } catch {
    }
    const uniqueLedger = /* @__PURE__ */ new Map();
    const pendingLedger = /* @__PURE__ */ new Map();
    const recentLedger = /* @__PURE__ */ new Map();
    const pendingCutoff = Date.now() - 15 * 6e4;
    for (const entry of paymentLedger.values()) {
      if (entry?.uid !== authUser.uid || entry.type !== "deposit") continue;
      if (!recentLedger.has(entry.reference)) {
        recentLedger.set(entry.reference, entry);
      }
      if (entry.status === "completed" && !entry.appliedToFirestore) {
        uniqueLedger.set(entry.reference, entry);
      } else if (entry.status === "pending" && (entry.updatedAt || 0) >= pendingCutoff) {
        pendingLedger.set(entry.reference, entry);
      }
    }
    const recentDeposits = Array.from(recentLedger.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 25).map((d) => ({
      reference: d.reference,
      provider: d.provider,
      amount: d.amount,
      bonusAwarded: d.bonusAwarded || 0,
      currency: d.currency,
      countryCode: d.countryCode,
      phone: d.phone,
      receiptNumber: d.receiptNumber,
      status: d.status,
      resultDesc: d.resultDesc,
      updatedAt: d.updatedAt
    }));
    const unappliedAdjustments = wallet.adminAdjustments.filter((a) => !a.appliedToFirestore);
    res.json({
      ok: true,
      authoritative,
      wallet,
      welcomeBonus: buildWelcomeBonusSummary(wallet),
      unappliedDeposits: Array.from(uniqueLedger.values()),
      pendingDeposits: Array.from(pendingLedger.values()).map((p) => ({
        reference: p.reference,
        provider: p.provider,
        amount: p.amount,
        currency: p.currency,
        phone: p.phone,
        updatedAt: p.updatedAt
      })),
      recentDeposits,
      unappliedAdjustments
    });
  });
  app.post("/api/player/wallet/mark-reconciled", requireFirebaseAuth, (req, res) => {
    const authUser = req.authUser;
    const paymentRefs = Array.isArray(req.body?.paymentRefs) ? req.body.paymentRefs.map((s) => String(s || "").trim()).filter(Boolean) : [];
    const adjustmentIds = Array.isArray(req.body?.adjustmentIds) ? req.body.adjustmentIds.map((s) => String(s || "").trim()).filter(Boolean) : [];
    let ledgerChanged = false;
    for (const ref of paymentRefs) {
      const entry = paymentLedger.get(ref);
      if (entry && entry.uid === authUser.uid) {
        entry.appliedToFirestore = true;
        entry.creditedOnServer = true;
        ledgerChanged = true;
      }
    }
    if (ledgerChanged) persistPaymentLedgerSync();
    const wallet = playersWalletStore.get(authUser.uid);
    if (wallet && adjustmentIds.length > 0) {
      const idSet = new Set(adjustmentIds);
      wallet.adminAdjustments = wallet.adminAdjustments.map(
        (adj) => idSet.has(adj.id) ? { ...adj, appliedToFirestore: true } : adj
      );
      playersWalletStore.set(authUser.uid, wallet);
      persistPlayersWalletSync();
    }
    res.json({ ok: true, wallet: playersWalletStore.get(authUser.uid) || null });
  });
  app.post("/api/player/wallet", requireFirebaseAuth, walletWriteRateLimit, async (req, res) => {
    const authUser = req.authUser;
    const existing = await hydrateServerWalletFromFirestoreIfUninitialized(authUser.uid);
    const op = req.body?.op;
    const isDepositOp = Boolean(req.body?.isDeposit);
    const paymentRef = typeof req.body?.paymentRef === "string" ? req.body.paymentRef.trim() : void 0;
    if (op && typeof op.id === "string" && op.id.trim()) {
      const opId = op.id.trim().slice(0, 80);
      if (isDepositOp) {
        if (paymentRef && existing.creditedPaymentRefs.includes(paymentRef)) {
          res.json({ ok: true, wallet: existing });
          return;
        }
        res.status(403).json({
          ok: false,
          error: "Deposits are credited strictly after verified payment provider confirmation.",
          wallet: existing
        });
        return;
      }
      if (!existing.appliedOpIds.includes(opId)) {
        const rawDelta = Number(op.delta);
        if (!Number.isFinite(rawDelta) || Math.abs(rawDelta) > 5e7) {
          res.status(400).json({ ok: false, error: "Invalid wallet operation amount.", wallet: existing });
          return;
        }
        const deltaCents = toMinorUnits(rawDelta);
        if (deltaCents === 0) {
          res.json({ ok: true, wallet: existing });
          return;
        }
        const kind = req.body?.kind === "fake" ? "fake" : req.body?.kind === "real" ? "real" : "wager";
        if (kind === "real" && deltaCents > 0) {
          res.status(403).json({
            ok: false,
            error: "Unverified direct wallet credits are not permitted.",
            wallet: existing
          });
          return;
        }
        if (deltaCents < 0) {
          const stakeCents = Math.abs(deltaCents);
          const availCents = kind === "fake" ? toMinorUnits(existing.fakeBalance) : kind === "real" ? toMinorUnits(existing.realBalance) : toMinorUnits(existing.balance);
          if (availCents < stakeCents) {
            res.status(400).json({
              ok: false,
              code: "insufficient_balance",
              error: `Insufficient balance. Available KSh ${fromMinorUnits(availCents).toFixed(2)}.`,
              wallet: existing
            });
            return;
          }
        }
        const isCasinoWager = Boolean(req.body?.isCasinoWager) && deltaCents < 0;
        const labelStr = String(op.label || "Game Action");
        const isCasinoCancelRefund = Boolean(req.body?.isCasinoCancelRefund) && deltaCents > 0 && /Bet Cancelled/i.test(labelStr);
        const updated = applyServerWalletChange({
          uid: authUser.uid,
          delta: fromMinorUnits(deltaCents),
          kind,
          label: labelStr,
          opId,
          status: "synced",
          isDeposit: false,
          isCasinoWager,
          isCasinoCancelRefund,
          paymentRef
        });
        res.json({
          ok: true,
          wallet: updated,
          welcomeBonus: buildWelcomeBonusSummary(updated)
        });
        return;
      } else if (op.status === "synced") {
        existing.ledger = existing.ledger.map(
          (x) => x.id === opId ? { ...x, status: "synced" } : x
        );
        playersWalletStore.set(authUser.uid, existing);
        persistPlayersWalletSync();
        res.json({
          ok: true,
          wallet: existing,
          welcomeBonus: buildWelcomeBonusSummary(existing)
        });
        return;
      }
    }
    res.json({
      ok: true,
      wallet: existing,
      welcomeBonus: buildWelcomeBonusSummary(existing)
    });
  });
  app.post("/api/player/wallet/loss-settlement", requireFirebaseAuth, async (req, res) => {
    const authUser = req.authUser;
    const stake = Number(req.body?.stake);
    const betId = String(req.body?.betId || "").trim().slice(0, 120);
    const reason = String(req.body?.reason || "Game round lost \u2014 stake remains deducted").trim().slice(0, 160);
    if (!betId || !Number.isFinite(stake) || stake <= 0 || stake > 5e7) {
      res.status(400).json({ ok: false, error: "Invalid loss settlement payload." });
      return;
    }
    await hydrateServerWalletFromFirestoreIfUninitialized(authUser.uid);
    const result = await walletLedger.settleBetLoss({
      uid: authUser.uid,
      stake: Number(stake.toFixed(2)),
      betId,
      reason,
      actor: "system:game_settlement"
    });
    enqueueDurableWalletStep(authUser.uid, async () => {
      await durableWallet.settleBetLoss({
        uid: authUser.uid,
        stakeCents: majorToCentsSafe(Number(stake.toFixed(2))),
        betId,
        description: reason,
        actor: "system:game_settlement"
      });
    });
    res.json({ ok: result.ok, duplicate: Boolean(result.duplicate) });
  });
  const PHONE_REGISTRY_FILE = path8.join(DATA_DIR2, "phone_account_registry.json");
  const phoneAccountRegistry = /* @__PURE__ */ new Map();
  let phoneRegistrySeeded = false;
  function normalizeCanonicalPhoneKey(raw) {
    const digits = String(raw || "").replace(/\D+/g, "");
    if (!digits) return "";
    if (digits.startsWith("2540") && digits.length === 13) return `254${digits.slice(4)}`;
    if (digits.startsWith("254") && digits.length === 12) return digits;
    if (digits.startsWith("0") && digits.length === 10 && (digits[1] === "7" || digits[1] === "1")) {
      return `254${digits.slice(1)}`;
    }
    if (digits.length === 9 && (digits[0] === "7" || digits[0] === "1")) {
      return `254${digits}`;
    }
    if (digits.length >= 9 && digits.length <= 15) return digits;
    return "";
  }
  function persistPhoneRegistrySync() {
    try {
      if (!fs8.existsSync(DATA_DIR2)) fs8.mkdirSync(DATA_DIR2, { recursive: true });
      fs8.writeFileSync(
        PHONE_REGISTRY_FILE,
        JSON.stringify(Array.from(phoneAccountRegistry.values()), null, 2),
        "utf8"
      );
    } catch {
    }
  }
  function ensurePhoneRegistrySeeded() {
    if (phoneRegistrySeeded) return;
    phoneRegistrySeeded = true;
    try {
      if (fs8.existsSync(PHONE_REGISTRY_FILE)) {
        const raw = fs8.readFileSync(PHONE_REGISTRY_FILE, "utf8");
        const list = JSON.parse(raw);
        if (Array.isArray(list)) {
          for (const item of list) {
            if (item?.phoneKey && item?.uid) {
              phoneAccountRegistry.set(item.phoneKey, item);
            }
          }
        }
      }
    } catch {
    }
    let changed = false;
    for (const p of playersMonitorStore.values()) {
      const key = normalizeCanonicalPhoneKey(p.phoneNumber || "");
      if (!key || !p.uid) continue;
      const existing = phoneAccountRegistry.get(key);
      if (!existing) {
        phoneAccountRegistry.set(key, {
          phoneKey: key,
          uid: p.uid,
          registeredAtIso: p.updatedAtIso || (/* @__PURE__ */ new Date()).toISOString()
        });
        changed = true;
      }
    }
    if (changed) persistPhoneRegistrySync();
  }
  app.get("/api/auth/check-phone", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    ensurePhoneRegistrySeeded();
    const key = normalizeCanonicalPhoneKey(String(req.query?.phone || ""));
    if (!key) {
      res.json({ ok: true, available: true });
      return;
    }
    const existing = phoneAccountRegistry.get(key);
    res.json({ ok: true, available: !existing });
  });
  app.post("/api/player/account/claim-phone", requireFirebaseAuth, (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    ensurePhoneRegistrySeeded();
    const authUser = req.authUser;
    const key = normalizeCanonicalPhoneKey(String(req.body?.phone || ""));
    if (!key) {
      res.json({ ok: true, phone: "", wallet: playersWalletStore.get(authUser.uid) || null });
      return;
    }
    const existing = phoneAccountRegistry.get(key);
    if (existing && existing.uid !== authUser.uid) {
      res.status(409).json({
        ok: false,
        code: "phone_already_registered",
        error: "This phone number is already registered to another SwariBet account. Sign in to that existing account so your wallet balance stays together."
      });
      return;
    }
    if (!existing) {
      phoneAccountRegistry.set(key, {
        phoneKey: key,
        uid: authUser.uid,
        registeredAtIso: (/* @__PURE__ */ new Date()).toISOString()
      });
      persistPhoneRegistrySync();
    }
    const rec = playersMonitorStore.get(authUser.uid);
    if (rec && normalizeCanonicalPhoneKey(rec.phoneNumber || "") !== key) {
      playersMonitorStore.set(authUser.uid, {
        ...rec,
        phoneNumber: `+${key}`,
        updatedAtIso: (/* @__PURE__ */ new Date()).toISOString()
      });
      persistPlayersMonitorSync();
    }
    const wallet = getOrInitServerWallet(authUser.uid);
    res.json({ ok: true, phone: `+${key}`, wallet });
  });
  const activeAccountSessions = /* @__PURE__ */ new Map();
  const activeGameSessions = /* @__PURE__ */ new Map();
  app.post("/api/player/session/claim", requireFirebaseAuth, (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const authUser = req.authUser;
    const sessionId = String(req.body?.sessionId || "").trim().slice(0, 80);
    const deviceLabel = String(req.body?.deviceLabel || "Another device").trim().slice(0, 60);
    if (!sessionId || sessionId.length < 8) {
      res.status(400).json({ ok: false, error: "Invalid sessionId." });
      return;
    }
    const prev = activeAccountSessions.get(authUser.uid);
    const now = Date.now();
    activeAccountSessions.set(authUser.uid, { sessionId, deviceLabel, updatedAtMs: now });
    if (prev && prev.sessionId !== sessionId) {
      const prevGame = activeGameSessions.get(authUser.uid);
      if (prevGame && prevGame.sessionId === prev.sessionId) {
        activeGameSessions.delete(authUser.uid);
      }
      broadcastRealtimeEvent("sessionConflict", {
        uid: authUser.uid,
        newSessionId: sessionId,
        deviceLabel,
        atMs: now
      });
    }
    res.json({ ok: true, activeSessionId: sessionId, replacedPrevious: Boolean(prev && prev.sessionId !== sessionId) });
  });
  app.post("/api/player/session/heartbeat", requireFirebaseAuth, (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const authUser = req.authUser;
    const sessionId = String(req.body?.sessionId || "").trim().slice(0, 80);
    const current = activeAccountSessions.get(authUser.uid);
    if (!current) {
      activeAccountSessions.set(authUser.uid, {
        sessionId,
        deviceLabel: "Current device",
        updatedAtMs: Date.now()
      });
      res.json({ ok: true, active: true });
      return;
    }
    if (current.sessionId !== sessionId) {
      res.json({ ok: true, active: false, reason: "other_device", deviceLabel: current.deviceLabel });
      return;
    }
    current.updatedAtMs = Date.now();
    res.json({ ok: true, active: true });
  });
  app.post("/api/player/game/claim", requireFirebaseAuth, (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const authUser = req.authUser;
    const sessionId = String(req.body?.sessionId || "").trim().slice(0, 80);
    const gameId = String(req.body?.gameId || "").trim().slice(0, 80);
    const gameTitle = String(req.body?.gameTitle || "Game").trim().slice(0, 80);
    if (!sessionId || !gameId) {
      res.status(400).json({ ok: false, error: "Missing sessionId or gameId." });
      return;
    }
    const prev = activeGameSessions.get(authUser.uid);
    const now = Date.now();
    activeGameSessions.set(authUser.uid, { sessionId, gameId, gameTitle, updatedAtMs: now });
    if (prev && prev.sessionId !== sessionId) {
      broadcastRealtimeEvent("gameConflict", {
        uid: authUser.uid,
        newSessionId: sessionId,
        gameId,
        gameTitle,
        atMs: now
      });
    }
    res.json({ ok: true, active: true, replacedPrevious: Boolean(prev && prev.sessionId !== sessionId) });
  });
  app.post("/api/player/game/release", requireFirebaseAuth, (req, res) => {
    const authUser = req.authUser;
    const sessionId = String(req.body?.sessionId || "").trim().slice(0, 80);
    const current = activeGameSessions.get(authUser.uid);
    if (current && current.sessionId === sessionId) {
      activeGameSessions.delete(authUser.uid);
    }
    res.json({ ok: true });
  });
  const playersBetsFile = path8.join(dataDir, "players_bets.json");
  const playersBetsStore = /* @__PURE__ */ new Map();
  try {
    if (fs8.existsSync(playersBetsFile)) {
      const parsed = JSON.parse(fs8.readFileSync(playersBetsFile, "utf8"));
      if (parsed && typeof parsed === "object") {
        for (const [uidKey, list] of Object.entries(parsed)) {
          if (uidKey && Array.isArray(list)) {
            playersBetsStore.set(uidKey, list.slice(0, 50));
          }
        }
      }
    }
  } catch {
  }
  function persistPlayersBetsSync() {
    try {
      if (!fs8.existsSync(dataDir)) fs8.mkdirSync(dataDir, { recursive: true });
      const entries = Array.from(playersBetsStore.entries()).slice(-500);
      fs8.writeFileSync(playersBetsFile, JSON.stringify(Object.fromEntries(entries), null, 2));
    } catch {
    }
  }
  app.get("/api/player/bets", requireFirebaseAuth, (req, res) => {
    const authUser = req.authUser;
    res.json({ ok: true, bets: playersBetsStore.get(authUser.uid) || [] });
  });
  app.post("/api/bets/place", requireFirebaseAuth, async (req, res) => {
    const authUser = req.authUser;
    const body = req.body;
    const betId = String(body?.betId || "").trim().slice(0, 128);
    const txId = String(body?.txId || "").trim().slice(0, 128);
    const ticketCode = String(body?.ticketCode || "").trim().slice(0, 24);
    const placedAt = String(body?.placedAt || formatNairobiDateTime(Date.now())).trim().slice(0, 40);
    const type = body?.type === "jackpot" || body?.type === "multi" ? body.type : "single";
    const rawSelections = Array.isArray(body?.selections) ? body.selections : [];
    const rawStake = Number(body?.stake);
    if (!/^[a-zA-Z0-9_-]{4,128}$/.test(betId) || !/^[a-zA-Z0-9_-]{4,128}$/.test(txId) || ticketCode.length < 4 || rawSelections.length < 1 || rawSelections.length > 25 || !Number.isFinite(rawStake) || rawStake < 10 || rawStake > 5e7) {
      res.status(400).json({ ok: false, error: "Invalid bet details." });
      return;
    }
    const safeStake = Number(rawStake.toFixed(2));
    const safeSelections = rawSelections.slice(0, 25).map((raw) => {
      const sel = raw && typeof raw === "object" ? raw : {};
      const rawOdd = Number(sel.odds);
      return {
        matchLabel: (String(sel.matchLabel || "Match").trim() || "Match").slice(0, 140),
        marketLabel: (String(sel.marketLabel || "1X2").trim() || "1X2").slice(0, 40),
        pickLabel: (String(sel.pickLabel || "Selection").trim() || "Selection").slice(0, 100),
        odds: Number(Math.max(1, Math.min(1e4, Number.isFinite(rawOdd) ? rawOdd : 1)).toFixed(2))
      };
    });
    const existingWallet = await hydrateServerWalletFromFirestoreIfUninitialized(authUser.uid);
    if (existingWallet.appliedOpIds.includes(txId)) {
      res.json({ ok: true, alreadyApplied: true, wallet: existingWallet });
      return;
    }
    if (Math.round(existingWallet.balance * 100) < Math.round(safeStake * 100)) {
      res.status(400).json({
        ok: false,
        error: "Insufficient wallet balance.",
        wallet: existingWallet
      });
      return;
    }
    const computedOdds = type === "jackpot" ? 1 : Number(
      Math.max(
        1,
        Math.min(
          1e5,
          safeSelections.reduce((acc, s) => acc * s.odds, 1)
        )
      ).toFixed(2)
    );
    const rawBonus = Number(body?.bonusAmount);
    const safeBonus = Math.max(0, Math.min(1e7, Number.isFinite(rawBonus) ? Math.round(rawBonus) : 0));
    const rawPotentialWin = Number(body?.potentialWin);
    const maxAllowedWin = type === "jackpot" ? 5e7 : Math.min(5e7, Math.round(safeStake * computedOdds + safeBonus) + 1);
    const safePotentialWin = Math.max(
      10,
      Math.min(
        maxAllowedWin,
        Number.isFinite(rawPotentialWin) ? Math.round(rawPotentialWin) : Math.round(safeStake * computedOdds)
      )
    );
    const updatedWallet = applyServerWalletChange({
      uid: authUser.uid,
      delta: -safeStake,
      kind: "wager",
      label: String(body?.label || `Bet Ticket ${ticketCode}`).slice(0, 140),
      opId: txId,
      status: "synced"
    });
    const betRecord = {
      id: betId,
      ticketCode,
      placedAt,
      type,
      selections: safeSelections,
      stake: safeStake,
      totalOdds: computedOdds,
      bonusAmount: safeBonus,
      potentialWin: safePotentialWin,
      status: "open",
      txId,
      createdAtMs: Date.now()
    };
    const prevBets = playersBetsStore.get(authUser.uid) || [];
    const nextBets = [betRecord, ...prevBets.filter((b) => b.id !== betId)].slice(0, 50);
    playersBetsStore.set(authUser.uid, nextBets);
    persistPlayersBetsSync();
    const mon = playersMonitorStore.get(authUser.uid);
    if (mon && !mon.recentBets.some((b) => b.ticketCode === ticketCode)) {
      mon.openBetsCount = (mon.openBetsCount || 0) + 1;
      mon.totalBetsCount = (mon.totalBetsCount || 0) + 1;
      mon.totalStaked = Number(((mon.totalStaked || 0) + safeStake).toFixed(2));
      mon.recentBets = [
        {
          ticketCode,
          type,
          stake: safeStake,
          potentialWin: safePotentialWin,
          status: "open",
          placedAt
        },
        ...mon.recentBets
      ].slice(0, 6);
      mon.balance = updatedWallet.balance;
      mon.realBalance = updatedWallet.realBalance;
      mon.fakeBalance = updatedWallet.fakeBalance;
      mon.updatedAtIso = (/* @__PURE__ */ new Date()).toISOString();
      playersMonitorStore.set(authUser.uid, mon);
      persistPlayersMonitorSync();
    }
    res.json({ ok: true, wallet: updatedWallet, bet: betRecord });
  });
  const crashFreeBetsFile = path8.join(dataDir, "crash_free_bets.json");
  const crashRainFile = path8.join(dataDir, "crash_rain_drops.json");
  const crashChatFile = path8.join(dataDir, "crash_chat.json");
  const crashFreeBetsStore = /* @__PURE__ */ new Map();
  const crashRainDrops = [];
  const crashChatMessages = [];
  const crashChatRateLimit = /* @__PURE__ */ new Map();
  try {
    if (fs8.existsSync(crashFreeBetsFile)) {
      const parsed = JSON.parse(fs8.readFileSync(crashFreeBetsFile, "utf8"));
      if (parsed && typeof parsed === "object") {
        for (const [uidKey, list] of Object.entries(parsed)) {
          if (uidKey && Array.isArray(list)) {
            crashFreeBetsStore.set(uidKey, list.slice(-100));
          }
        }
      }
    }
  } catch {
  }
  try {
    if (fs8.existsSync(crashRainFile)) {
      const parsed = JSON.parse(fs8.readFileSync(crashRainFile, "utf8"));
      if (Array.isArray(parsed)) {
        const now = Date.now();
        crashRainDrops.push(
          ...parsed.slice(-50).map((d) => ({
            ...d,
            active: Boolean(d.active) && now < Number(d.expiresAtMs || 0)
          }))
        );
      }
    }
  } catch {
  }
  try {
    if (fs8.existsSync(crashChatFile)) {
      const parsed = JSON.parse(fs8.readFileSync(crashChatFile, "utf8"));
      if (Array.isArray(parsed)) {
        crashChatMessages.push(...parsed.slice(-120));
      }
    }
  } catch {
  }
  function persistCrashFreeBetsSync() {
    try {
      if (!fs8.existsSync(dataDir)) fs8.mkdirSync(dataDir, { recursive: true });
      const entries = Array.from(crashFreeBetsStore.entries()).slice(-1e3);
      fs8.writeFileSync(crashFreeBetsFile, JSON.stringify(Object.fromEntries(entries), null, 2));
    } catch {
    }
  }
  function persistCrashRainSync() {
    try {
      if (!fs8.existsSync(dataDir)) fs8.mkdirSync(dataDir, { recursive: true });
      fs8.writeFileSync(crashRainFile, JSON.stringify(crashRainDrops.slice(-50), null, 2));
    } catch {
    }
  }
  function persistCrashChatSync() {
    try {
      if (!fs8.existsSync(dataDir)) fs8.mkdirSync(dataDir, { recursive: true });
      fs8.writeFileSync(crashChatFile, JSON.stringify(crashChatMessages.slice(-120), null, 2));
    } catch {
    }
  }
  function formatRainForClient(drop, viewerUid) {
    const claimedCount = drop.claimedBy.length;
    const remainingSlots = Math.max(0, drop.totalSlots - claimedCount);
    const expired = Date.now() >= drop.expiresAtMs;
    return {
      id: drop.id,
      amount: drop.amount,
      totalSlots: drop.totalSlots,
      claimedCount,
      remainingSlots,
      claimedByMe: Boolean(viewerUid && drop.claimedBy.includes(viewerUid)),
      message: drop.message,
      gameId: drop.gameId || null,
      active: drop.active && !expired && remainingSlots > 0,
      createdAtMs: drop.createdAtMs,
      expiresAtMs: drop.expiresAtMs
    };
  }
  function maskPlayerAuthor(uid, email, requestedName) {
    const cleanReq = String(requestedName || "").replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 24);
    if (cleanReq && !cleanReq.includes("@")) return cleanReq;
    const mon = playersMonitorStore.get(uid);
    const monName = String(mon?.displayName || "").trim();
    if (monName && !monName.includes("@")) return monName.slice(0, 24);
    const rawEmail = String(email || mon?.email || "").trim();
    if (rawEmail.includes("@")) {
      const prefix = rawEmail.split("@")[0].replace(/[^a-zA-Z0-9_.-]/g, "");
      if (prefix.length >= 3) {
        return `${prefix.slice(0, 3)}***${prefix.slice(-2)}`;
      }
      if (prefix.length > 0) return `${prefix}***`;
    }
    return `swari_${uid.slice(-4)}`;
  }
  function getActiveRainList(viewerUid) {
    const now = Date.now();
    return crashRainDrops.filter((d) => d.createdAtMs > now - 24 * 60 * 60 * 1e3).slice(-15).reverse().map((d) => formatRainForClient(d, viewerUid));
  }
  app.get("/api/crash/free-bets", requireFirebaseAuth, (req, res) => {
    const authUser = req.authUser;
    const gameId = typeof req.query.gameId === "string" ? req.query.gameId.trim() : "";
    const all = crashFreeBetsStore.get(authUser.uid) || [];
    const unused = all.filter(
      (v) => !v.usedAtMs && (!gameId || !v.gameId || v.gameId === gameId)
    );
    res.json({ ok: true, freeBets: unused });
  });
  app.post("/api/crash/free-bets/use", requireFirebaseAuth, (req, res) => {
    const authUser = req.authUser;
    const voucherId = String(req.body?.voucherId || "").trim();
    const gameId = String(req.body?.gameId || "").trim();
    const list = crashFreeBetsStore.get(authUser.uid) || [];
    const idx = voucherId ? list.findIndex((v) => v.id === voucherId && !v.usedAtMs) : list.findIndex((v) => !v.usedAtMs && (!gameId || !v.gameId || v.gameId === gameId));
    if (idx === -1) {
      res.status(404).json({ ok: false, error: "No matching unused free bet available." });
      return;
    }
    const target = list[idx];
    if (target.gameId && gameId && target.gameId !== gameId) {
      res.status(400).json({ ok: false, error: "This free bet is restricted to another game." });
      return;
    }
    target.usedAtMs = Date.now();
    list[idx] = target;
    crashFreeBetsStore.set(authUser.uid, list);
    persistCrashFreeBetsSync();
    broadcastRealtimeEvent("crashFreeBets", { uid: authUser.uid, updatedAtMs: Date.now() });
    res.json({ ok: true, voucher: target });
  });
  app.post("/api/crash/free-bets/refund", requireFirebaseAuth, (req, res) => {
    const authUser = req.authUser;
    const voucherId = String(req.body?.voucherId || "").trim();
    if (!voucherId) {
      res.status(400).json({ ok: false, error: "Missing voucherId." });
      return;
    }
    const list = crashFreeBetsStore.get(authUser.uid) || [];
    const idx = list.findIndex((v) => v.id === voucherId && Boolean(v.usedAtMs));
    if (idx === -1) {
      res.status(404).json({ ok: false, error: "Voucher not found or not currently used." });
      return;
    }
    const target = list[idx];
    if (!target.usedAtMs || Date.now() - target.usedAtMs > 12e4) {
      res.status(400).json({ ok: false, error: "Free bet can no longer be cancelled." });
      return;
    }
    delete target.usedAtMs;
    list[idx] = target;
    crashFreeBetsStore.set(authUser.uid, list);
    persistCrashFreeBetsSync();
    broadcastRealtimeEvent("crashFreeBets", { uid: authUser.uid, updatedAtMs: Date.now() });
    res.json({ ok: true, voucher: target });
  });
  app.get("/api/crash/rain", async (req, res) => {
    let viewerUid;
    const authHeader = req.headers.authorization || "";
    if (authHeader.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim();
      const verified = await verifyFirebaseIdToken(token);
      if (verified) viewerUid = verified.uid;
    }
    res.json({ ok: true, rains: getActiveRainList(viewerUid) });
  });
  app.post("/api/crash/rain/:id/claim", requireFirebaseAuth, (req, res) => {
    const authUser = req.authUser;
    const rainId = String(req.params.id || "").trim();
    const drop = crashRainDrops.find((d) => d.id === rainId);
    if (!drop) {
      res.status(404).json({ ok: false, error: "Rain drop not found." });
      return;
    }
    if (!drop.active || Date.now() >= drop.expiresAtMs) {
      drop.active = false;
      res.status(400).json({ ok: false, error: "This rain drop has expired." });
      return;
    }
    if (drop.claimedBy.includes(authUser.uid)) {
      res.status(409).json({ ok: false, error: "You already claimed this rain drop." });
      return;
    }
    if (drop.claimedBy.length >= drop.totalSlots) {
      drop.active = false;
      res.status(409).json({ ok: false, error: "All free bets from this rain have been claimed." });
      return;
    }
    drop.claimedBy.push(authUser.uid);
    if (drop.claimedBy.length >= drop.totalSlots) {
      drop.active = false;
    }
    persistCrashRainSync();
    const voucher = {
      id: `fb_${crypto7.randomBytes(6).toString("hex")}`,
      uid: authUser.uid,
      amount: drop.amount,
      ...drop.gameId ? { gameId: drop.gameId } : {},
      note: drop.message || "Free Bet Rain",
      grantedBy: drop.createdBy,
      source: "rain",
      rainId: drop.id,
      createdAtMs: Date.now()
    };
    const existing = crashFreeBetsStore.get(authUser.uid) || [];
    crashFreeBetsStore.set(authUser.uid, [...existing.slice(-99), voucher]);
    persistCrashFreeBetsSync();
    const rainDto = formatRainForClient(drop, authUser.uid);
    broadcastRealtimeEvent("crashRain", { rain: formatRainForClient(drop) });
    broadcastRealtimeEvent("crashFreeBets", { uid: authUser.uid, voucher });
    res.json({ ok: true, voucher, rain: rainDto });
  });
  app.get("/api/crash/chat", (_req, res) => {
    res.json({ ok: true, messages: crashChatMessages.slice(-80) });
  });
  app.post("/api/crash/chat", requireFirebaseAuth, (req, res) => {
    const authUser = req.authUser;
    const now = Date.now();
    const lastMs = crashChatRateLimit.get(authUser.uid) || 0;
    if (now - lastMs < 1500) {
      res.status(429).json({ ok: false, error: "Please wait a moment before sending another message." });
      return;
    }
    const rawText = String(req.body?.text || "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
    if (!rawText) {
      res.status(400).json({ ok: false, error: "Message cannot be empty." });
      return;
    }
    if (rawText.length > 200) {
      res.status(400).json({ ok: false, error: "Message must be 200 characters or fewer." });
      return;
    }
    crashChatRateLimit.set(authUser.uid, now);
    const avatarRaw = Number(req.body?.avatarIdx);
    const avatarIdx = Number.isFinite(avatarRaw) ? Math.abs(Math.floor(avatarRaw)) % 12 : 0;
    const msg = {
      id: `msg_${crypto7.randomBytes(6).toString("hex")}`,
      uid: authUser.uid,
      author: maskPlayerAuthor(authUser.uid, authUser.email, req.body?.displayName),
      avatarIdx,
      text: rawText,
      kind: "chat",
      createdAtMs: now
    };
    crashChatMessages.push(msg);
    if (crashChatMessages.length > 120) {
      crashChatMessages.splice(0, crashChatMessages.length - 120);
    }
    persistCrashChatSync();
    broadcastRealtimeEvent("crashChat", { message: msg });
    res.json({ ok: true, message: msg });
  });
  app.get("/api/admin/crash/promos", requireFirebaseAuth, requireAdminAuth, (_req, res) => {
    const unusedSummary = [];
    for (const [uid, list] of crashFreeBetsStore.entries()) {
      const unused = list.filter((v) => !v.usedAtMs);
      if (unused.length === 0 && list.length === 0) continue;
      const mon = playersMonitorStore.get(uid);
      unusedSummary.push({
        uid,
        displayName: String(mon?.displayName || mon?.email || `swari_${uid.slice(-5)}`),
        unusedCount: unused.length,
        unusedValue: Number(unused.reduce((acc, v) => acc + v.amount, 0).toFixed(2)),
        totalGranted: list.length
      });
    }
    unusedSummary.sort((a, b) => b.unusedValue - a.unusedValue || b.totalGranted - a.totalGranted);
    res.json({
      ok: true,
      rains: getActiveRainList(),
      freeBetUsers: unusedSummary.slice(0, 40)
    });
  });
  app.post("/api/admin/crash/free-bets/grant", requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const authUser = req.authUser;
    const targetUid = String(req.body?.uid || "").trim();
    const count = Math.floor(Number(req.body?.count));
    const amount = Number(Number(req.body?.amount).toFixed(2));
    const gameId = String(req.body?.gameId || "").trim().slice(0, 64);
    const note = String(req.body?.note || "").trim().slice(0, 120);
    if (!targetUid || targetUid.length > 128) {
      res.status(400).json({ ok: false, error: "Select a valid player UID." });
      return;
    }
    if (!Number.isFinite(count) || count < 1 || count > 50) {
      res.status(400).json({ ok: false, error: "Count must be between 1 and 50 free bets." });
      return;
    }
    if (!Number.isFinite(amount) || amount < 10 || amount > 5e4) {
      res.status(400).json({ ok: false, error: "Amount per free bet must be between KES 10 and KES 50,000." });
      return;
    }
    const now = Date.now();
    const created = [];
    for (let i = 0; i < count; i += 1) {
      created.push({
        id: `fb_${crypto7.randomBytes(6).toString("hex")}`,
        uid: targetUid,
        amount,
        ...gameId ? { gameId } : {},
        note: note || "Admin Crash Free Bet",
        grantedBy: authUser.email || authUser.uid,
        source: "admin",
        createdAtMs: now
      });
    }
    const prev = crashFreeBetsStore.get(targetUid) || [];
    crashFreeBetsStore.set(targetUid, [...prev.slice(-(100 - created.length)), ...created]);
    persistCrashFreeBetsSync();
    broadcastRealtimeEvent("crashFreeBets", {
      uid: targetUid,
      grantedCount: count,
      amount,
      updatedAtMs: now
    });
    res.json({ ok: true, granted: count, amount, vouchers: created });
  });
  app.post("/api/admin/crash/rain", requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const authUser = req.authUser;
    const amount = Number(Number(req.body?.amount).toFixed(2));
    const slots = Math.floor(Number(req.body?.slots));
    const rawSeconds = req.body?.expiresSeconds !== void 0 && req.body?.expiresSeconds !== null ? Number(req.body.expiresSeconds) : 4;
    const expiresSeconds = Math.min(
      300,
      Math.max(4, Math.floor(Number.isFinite(rawSeconds) ? rawSeconds : 4))
    );
    const gameId = String(req.body?.gameId || "").trim().slice(0, 64);
    const message = String(req.body?.message || "").replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, 140) || `Free Bet Rain! Claim KES ${amount.toLocaleString()} free bet in ${expiresSeconds}s!`;
    if (!Number.isFinite(amount) || amount < 10 || amount > 5e3) {
      res.status(400).json({ ok: false, error: "Rain amount must be between KES 10 and KES 5,000." });
      return;
    }
    if (!Number.isFinite(slots) || slots < 1 || slots > 500) {
      res.status(400).json({ ok: false, error: "Claim slots must be between 1 and 500." });
      return;
    }
    const now = Date.now();
    const drop = {
      id: `rain_${crypto7.randomBytes(6).toString("hex")}`,
      amount,
      totalSlots: slots,
      claimedBy: [],
      message,
      ...gameId ? { gameId } : {},
      createdBy: authUser.email || authUser.uid,
      active: true,
      createdAtMs: now,
      expiresAtMs: now + expiresSeconds * 1e3
    };
    crashRainDrops.push(drop);
    if (crashRainDrops.length > 50) {
      crashRainDrops.splice(0, crashRainDrops.length - 50);
    }
    persistCrashRainSync();
    const chatMsg = {
      id: `msg_${crypto7.randomBytes(6).toString("hex")}`,
      uid: "system",
      author: "SwariBet Rain",
      avatarIdx: 0,
      text: message,
      kind: "rain",
      rainId: drop.id,
      createdAtMs: now
    };
    crashChatMessages.push(chatMsg);
    if (crashChatMessages.length > 120) {
      crashChatMessages.splice(0, crashChatMessages.length - 120);
    }
    persistCrashChatSync();
    setTimeout(() => {
      if (drop.active) {
        drop.active = false;
        persistCrashRainSync();
        broadcastRealtimeEvent("crashRain", { rain: formatRainForClient(drop) });
      }
    }, expiresSeconds * 1e3 + 50);
    const rainDto = formatRainForClient(drop);
    broadcastRealtimeEvent("crashRain", { rain: rainDto });
    broadcastRealtimeEvent("crashChat", { message: chatMsg });
    res.json({ ok: true, rain: rainDto });
  });
  app.post("/api/admin/players/:uid/credit", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const authUser = req.authUser;
    const targetUid = String(req.params.uid || "").trim();
    if (!targetUid || targetUid.length > 128) {
      res.status(400).json({ ok: false, error: "Invalid client UID." });
      return;
    }
    const kind = req.body?.kind === "fake" ? "fake" : "real";
    const action = req.body?.action === "deduct" ? "deduct" : "add";
    const rawAmount = Number(req.body?.amount);
    const note = String(req.body?.note || "").trim().slice(0, 120);
    if (!Number.isFinite(rawAmount) || rawAmount <= 0 || rawAmount > 1e7) {
      res.status(400).json({ ok: false, error: "Enter an amount between 1 and 10,000,000." });
      return;
    }
    if (note.length < 4) {
      res.status(400).json({
        ok: false,
        error: "Enter a clear reason (at least 4 characters) for every manual wallet adjustment."
      });
      return;
    }
    const amountCents = toMinorUnits(rawAmount);
    const safeAmount = fromMinorUnits(amountCents);
    const wallet = await hydrateServerWalletFromFirestoreIfUninitialized(targetUid);
    if (action === "deduct") {
      if (kind === "real" && toMinorUnits(wallet.realBalance) < amountCents) {
        res.status(400).json({
          ok: false,
          error: `Client only has KSh ${wallet.realBalance.toLocaleString()} in Real Balance.`
        });
        return;
      }
      if (kind === "fake" && toMinorUnits(wallet.fakeBalance) < amountCents) {
        res.status(400).json({
          ok: false,
          error: `Client only has KSh ${wallet.fakeBalance.toLocaleString()} in Fake/Promo Balance.`
        });
        return;
      }
    }
    const signedDelta = action === "deduct" ? -safeAmount : safeAmount;
    const adjId = `adj_${Date.now().toString(36)}_${crypto7.randomBytes(3).toString("hex")}`;
    const labelPrefix = kind === "fake" ? action === "add" ? "Admin Fake/Promo Credit" : "Admin Fake/Promo Deduction" : action === "add" ? "Admin Real Money Adjustment (+)" : "Admin Real Money Adjustment (-)";
    const finalNote = `${labelPrefix}: ${note}`;
    if (kind === "real") {
      const ledgerRes = await walletLedger.adminAdjust({
        uid: targetUid,
        delta: signedDelta,
        reference: adjId,
        reason: note,
        actor: authUser.email || authUser.uid,
        idempotencyKey: `admin_adj:${adjId}`
      });
      if (!ledgerRes.ok) {
        res.status(400).json({ ok: false, error: ledgerRes.error || "Could not record adjustment." });
        return;
      }
    }
    const updated = applyServerWalletChange({
      uid: targetUid,
      delta: signedDelta,
      kind,
      label: finalNote,
      opId: adjId,
      status: "synced",
      isDeposit: false,
      skipLedgerMirror: true,
      adminAdjustment: {
        id: adjId,
        uid: targetUid,
        kind,
        delta: signedDelta,
        note: finalNote,
        adminEmail: authUser.email || "admin",
        createdAtIso: (/* @__PURE__ */ new Date()).toISOString(),
        appliedToFirestore: false
      }
    });
    res.json({
      ok: true,
      wallet: updated,
      adjustment: updated.adminAdjustments[0],
      message: `${action === "add" ? "Credited" : "Deducted"} KSh ${safeAmount.toLocaleString()} ${kind === "fake" ? "Fake/Promo Chips" : "Real Cash"}. New Real: KSh ${updated.realBalance.toLocaleString()} \xB7 Fake: KSh ${updated.fakeBalance.toLocaleString()}.`
    });
  });
  app.get("/api/wallet/account", requireFirebaseAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const authUser = req.authUser;
    const result = await durableWallet.getAccount(authUser.uid);
    if (!result.ok || !result.account) {
      const code = result.code === "primary_db_unavailable" ? 503 : 400;
      res.status(code).json({
        ok: false,
        code: result.code,
        error: result.error || "Authoritative wallet unavailable."
      });
      return;
    }
    const acct = result.account;
    res.json({
      ok: true,
      source: "firestore-primary",
      account: {
        ...acct,
        availableBalanceMajor: centsToMajor(acct.availableBalance),
        reservedBalanceMajor: centsToMajor(acct.reservedBalance),
        fakeBalanceMajor: centsToMajor(acct.fakeBalance),
        totalBalanceMajor: centsToMajor(acct.availableBalance + acct.fakeBalance)
      }
    });
  });
  app.get("/api/wallet/ledger", requireFirebaseAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const authUser = req.authUser;
    const limitParam = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
    const result = await durableWallet.listLedger(authUser.uid, limitParam);
    if (!result.ok) {
      res.status(503).json({ ok: false, error: result.error || "Authoritative ledger unavailable." });
      return;
    }
    res.json({
      ok: true,
      source: "firestore-primary",
      entries: result.entries.map((e) => ({
        ...e,
        amountMajor: centsToMajor(e.amount),
        balanceBeforeMajor: centsToMajor(e.balanceBefore),
        balanceAfterMajor: centsToMajor(e.balanceAfter)
      }))
    });
  });
  app.get("/api/admin/wallet/status", requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const info = getPrimaryProjectInfo();
    const primaryReady = await durableWallet.isAvailable();
    const envStatus = getStoredFirebaseEnvStatus();
    const secondaryConfigured = Boolean(envStatus.FIREBASE_SECONDARY_DATABASE_ID);
    res.json({
      ok: true,
      primaryDb: {
        projectId: info.projectId,
        databaseId: info.databaseId,
        credentialSource: info.credentialSource,
        readyForDurableWrites: primaryReady,
        role: "authoritative_financial_source"
      },
      secondaryDb: {
        projectId: envStatus.FIREBASE_SECONDARY_PROJECT_ID,
        databaseId: envStatus.FIREBASE_SECONDARY_DATABASE_ID,
        configured: secondaryConfigured,
        role: "mirror_only_never_balance_source"
      },
      requiredEnvIfNotReady: primaryReady ? [] : ["FIREBASE_SERVICE_ACCOUNT_JSON", "FIREBASE_PROJECT_ID", "FIREBASE_DATABASE_ID"]
    });
  });
  app.get("/api/admin/wallet/accounts/:uid", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const targetUid = String(req.params.uid || "").trim();
    if (!targetUid || targetUid.length > 128) {
      res.status(400).json({ ok: false, error: "Invalid user ID." });
      return;
    }
    const acctRes = await durableWallet.getAccount(targetUid);
    if (!acctRes.ok || !acctRes.account) {
      res.status(acctRes.code === "primary_db_unavailable" ? 503 : 400).json({
        ok: false,
        code: acctRes.code,
        error: acctRes.error || "Could not load wallet account."
      });
      return;
    }
    const ledgerRes = await durableWallet.listLedger(targetUid, 100);
    res.json({
      ok: true,
      account: {
        ...acctRes.account,
        availableBalanceMajor: centsToMajor(acctRes.account.availableBalance),
        reservedBalanceMajor: centsToMajor(acctRes.account.reservedBalance),
        fakeBalanceMajor: centsToMajor(acctRes.account.fakeBalance)
      },
      entries: (ledgerRes.entries || []).map((e) => ({
        ...e,
        amountMajor: centsToMajor(e.amount),
        balanceBeforeMajor: centsToMajor(e.balanceBefore),
        balanceAfterMajor: centsToMajor(e.balanceAfter)
      }))
    });
  });
  app.post("/api/admin/wallet/adjust", requireFirebaseAuth, requireAdminAuth, adminWalletRateLimit, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const authUser = req.authUser;
    const targetUid = String(req.body?.uid || "").trim();
    const kind = req.body?.kind === "fake" ? "fake" : "real";
    const rawDelta = Number(req.body?.delta);
    const reason = String(req.body?.reason || "").trim().slice(0, 200);
    const ref = String(req.body?.reference || `adj_${Date.now().toString(36)}_${crypto7.randomBytes(3).toString("hex")}`).trim();
    if (!targetUid || !Number.isFinite(rawDelta) || rawDelta === 0) {
      res.status(400).json({ ok: false, error: "Valid UID and non-zero delta are required." });
      return;
    }
    if (reason.length < 4) {
      res.status(400).json({ ok: false, error: "A clear audit reason (min 4 characters) is required." });
      return;
    }
    const result = await durableWallet.adminAdjustWallet({
      uid: targetUid,
      deltaCents: majorToCentsSafe(rawDelta),
      kind,
      reference: ref,
      reason,
      actor: authUser.email || authUser.uid
    });
    if (!result.ok) {
      res.status(result.code === "primary_db_unavailable" ? 503 : 400).json(result);
      return;
    }
    res.json({
      ok: true,
      transactionId: result.transactionId,
      duplicate: Boolean(result.duplicate),
      account: result.account,
      ledgerEntry: result.ledgerEntry
    });
  });
  app.post("/api/admin/wallet/migration-report", requireFirebaseAuth, requireAdminAuth, adminWalletRateLimit, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const dryRun = req.body?.dryRun !== false;
    const confirmBackupComplete = req.body?.confirmBackupComplete === true;
    if (!dryRun && !confirmBackupComplete) {
      res.status(400).json({
        ok: false,
        error: "Live migration blocked: export a Firestore backup first and pass confirmBackupComplete: true."
      });
      return;
    }
    const primaryDb2 = await getPrimaryAdminDb();
    if (!primaryDb2) {
      res.status(503).json({
        ok: false,
        code: "primary_db_unavailable",
        error: "Primary Firestore database credentials are not configured. Set FIREBASE_SERVICE_ACCOUNT_JSON first."
      });
      return;
    }
    const usersSnap = await primaryDb2.collection("users").limit(500).get();
    const legacyUsers = usersSnap.docs.map((d) => {
      const data = d.data() || {};
      const totalCents = Math.max(0, majorToCentsSafe(Number(data.balance) || 0) || 0);
      const fakeCents = Math.max(0, Math.min(totalCents, majorToCentsSafe(Number(data.fakeBalance) || 0) || 0));
      const realCents = data.realBalance !== void 0 && Number.isFinite(Number(data.realBalance)) ? Math.max(0, Math.min(totalCents, majorToCentsSafe(Number(data.realBalance)) || 0)) : Math.max(0, totalCents - fakeCents);
      return {
        uid: String(data.uid || d.id),
        primaryLegacyBalanceCents: realCents,
        primaryLegacyFakeCents: fakeCents,
        sourceLabel: "primary:users"
      };
    });
    const report = await durableWallet.runMigrationBatch({ legacyUsers, dryRun });
    res.json({ ok: true, report });
  });
  app.get("/api/admin/finance/ledger-summary", requireFirebaseAuth, requireAdminAuth, (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const summary = walletLedger.getFinancialSummary(getRealBalancesMap(), 150);
    const uniquePayments = /* @__PURE__ */ new Map();
    for (const entry of paymentLedger.values()) {
      if (entry?.reference && !uniquePayments.has(entry.reference)) {
        uniquePayments.set(entry.reference, entry);
      }
    }
    let livePendingCount = 0;
    let livePendingCents = 0;
    let liveFailedCount = 0;
    let liveFailedCents = 0;
    for (const p of uniquePayments.values()) {
      const amtCents = Math.max(0, toMinorUnits(Number(p.amount) || 0) || 0);
      if (p.status === "pending" || p.status === "pending_review") {
        livePendingCount += 1;
        livePendingCents += amtCents;
      } else if (p.status === "failed") {
        liveFailedCount += 1;
        liveFailedCents += amtCents;
      }
    }
    res.json({
      ok: true,
      summary: {
        ...summary,
        pendingPaymentsCount: livePendingCount,
        pendingPaymentsAmount: fromMinorUnits(livePendingCents),
        failedTransactionsCount: liveFailedCount,
        failedTransactionsAmount: fromMinorUnits(liveFailedCents)
      }
    });
  });
  app.post("/api/admin/finance/reverse-entry", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const authUser = req.authUser;
    const targetUid = String(req.body?.uid || "").trim();
    const entryId = String(req.body?.entryId || "").trim();
    const reason = String(req.body?.reason || "").trim().slice(0, 180);
    if (!targetUid || !entryId) {
      res.status(400).json({ ok: false, error: "Missing user ID or ledger entry ID." });
      return;
    }
    if (reason.length < 4) {
      res.status(400).json({
        ok: false,
        error: "Enter a clear reason (at least 4 characters) for every reversal."
      });
      return;
    }
    const revRes = await walletLedger.reverseEntry({
      uid: targetUid,
      originalEntryId: entryId,
      reason,
      actor: authUser.email || authUser.uid
    });
    if (!revRes.ok || !revRes.entry) {
      res.status(400).json({ ok: false, error: revRes.error || "Could not reverse entry." });
      return;
    }
    if (!revRes.duplicate && revRes.entry.deltaCents !== 0) {
      applyServerWalletChange({
        uid: targetUid,
        delta: fromMinorUnits(revRes.entry.deltaCents),
        kind: "real",
        label: `Reversal of ${revRes.entry.reference}: ${reason}`,
        opId: `rev_${revRes.entry.id}`,
        status: "synced",
        skipLedgerMirror: true,
        adminAdjustment: {
          id: `rev_${revRes.entry.id}`,
          uid: targetUid,
          kind: "real",
          delta: fromMinorUnits(revRes.entry.deltaCents),
          note: `Reversal: ${reason}`,
          adminEmail: authUser.email || "admin",
          createdAtIso: (/* @__PURE__ */ new Date()).toISOString(),
          appliedToFirestore: false
        }
      });
    }
    res.json({
      ok: true,
      entry: revRes.entry,
      duplicate: Boolean(revRes.duplicate),
      summary: walletLedger.getFinancialSummary(getRealBalancesMap(), 150),
      message: revRes.duplicate ? "Entry was already reversed." : `Reversed KSh ${revRes.entry.amount.toLocaleString()} with audit entry ${revRes.entry.id}.`
    });
  });
  app.post("/api/admin/players/:uid/withdraw", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const authUser = req.authUser;
    const targetUid = String(req.params.uid || "").trim();
    const kind = req.body?.kind === "fake" ? "fake" : "real";
    const rawAmount = Number(req.body?.amount);
    const reason = String(req.body?.reason || "").trim().slice(0, 160);
    if (!targetUid || targetUid.length > 128) {
      res.status(400).json({ ok: false, error: "Invalid client UID." });
      return;
    }
    if (!Number.isFinite(rawAmount) || rawAmount <= 0 || rawAmount > 1e7) {
      res.status(400).json({ ok: false, error: "Enter a withdrawal amount greater than 0." });
      return;
    }
    if (reason.length < 4) {
      res.status(400).json({
        ok: false,
        error: "Enter a clear reason (at least 4 characters) for every admin withdrawal."
      });
      return;
    }
    const amountCents = toMinorUnits(rawAmount);
    const safeAmount = fromMinorUnits(amountCents);
    const wallet = await hydrateServerWalletFromFirestoreIfUninitialized(targetUid);
    if (kind === "real" && toMinorUnits(wallet.realBalance) < amountCents) {
      res.status(400).json({
        ok: false,
        error: `Insufficient Real Balance (available KSh ${wallet.realBalance.toLocaleString()}).`
      });
      return;
    }
    if (kind === "fake" && toMinorUnits(wallet.fakeBalance) < amountCents) {
      res.status(400).json({
        ok: false,
        error: `Insufficient Fake/Promo Balance (available KSh ${wallet.fakeBalance.toLocaleString()}).`
      });
      return;
    }
    const ref = `admwdr_${Date.now().toString(36)}_${crypto7.randomBytes(3).toString("hex")}`;
    if (kind === "real") {
      const wRes = await walletLedger.deductWithdrawal({
        uid: targetUid,
        amount: safeAmount,
        reference: ref,
        reason: `Admin withdrawal: ${reason}`,
        actor: authUser.email || authUser.uid
      });
      if (!wRes.ok) {
        res.status(400).json({ ok: false, error: wRes.error || "Could not deduct withdrawal." });
        return;
      }
    }
    const updated = applyServerWalletChange({
      uid: targetUid,
      delta: -safeAmount,
      kind,
      label: `Admin Withdrawal: ${reason}`,
      opId: ref,
      status: "synced",
      isWithdrawal: kind === "real",
      skipLedgerMirror: true,
      adminAdjustment: {
        id: ref,
        uid: targetUid,
        kind,
        delta: -safeAmount,
        note: `Admin withdrawal: ${reason}`,
        adminEmail: authUser.email || "admin",
        createdAtIso: (/* @__PURE__ */ new Date()).toISOString(),
        appliedToFirestore: false
      }
    });
    res.json({
      ok: true,
      wallet: updated,
      message: `Withdrew KSh ${safeAmount.toLocaleString()} from ${kind === "fake" ? "Fake/Promo Chips" : "Real Balance"}. New Real: KSh ${updated.realBalance.toLocaleString()}.`
    });
  });
  app.post("/api/admin/players/:uid/reset-password-link", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const targetUid = String(req.params.uid || "").trim();
    if (!targetUid || targetUid.length > 128) {
      res.status(400).json({ ok: false, error: "Invalid client UID." });
      return;
    }
    try {
      const adminApp = await getPrimaryAdminApp();
      if (!adminApp) {
        res.status(503).json({
          ok: false,
          error: "Passwords are never stored in readable form for security. Configure Firebase Admin credentials to generate a password reset link."
        });
        return;
      }
      const { getAuth } = await import("firebase-admin/auth");
      const authAdmin = getAuth(adminApp);
      const userRec = await authAdmin.getUser(targetUid);
      const email = String(userRec.email || req.body?.email || "").trim();
      if (!email) {
        res.status(400).json({
          ok: false,
          error: "This account does not have an email address attached. Passwords are encrypted and cannot be viewed directly."
        });
        return;
      }
      const resetLink = await authAdmin.generatePasswordResetLink(email);
      res.json({
        ok: true,
        email,
        resetLink,
        message: `Generated a safe password reset link for ${email}. Passwords themselves are securely hashed and never viewable.`
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? `Could not generate reset link: ${err.message}` : "Could not generate password reset link."
      });
    }
  });
  app.delete("/api/admin/players/:uid", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const authUser = req.authUser;
    const targetUid = String(req.params.uid || "").trim();
    if (!targetUid || targetUid.length > 128) {
      res.status(400).json({ ok: false, error: "Invalid client UID." });
      return;
    }
    if (targetUid === authUser.uid) {
      res.status(400).json({ ok: false, error: "You cannot delete your own active admin account." });
      return;
    }
    let authDeleted = false;
    let firestoreDeleted = false;
    try {
      const adminApp = await getPrimaryAdminApp();
      if (adminApp) {
        const { getAuth } = await import("firebase-admin/auth");
        await getAuth(adminApp).deleteUser(targetUid).then(() => {
          authDeleted = true;
        }).catch(() => {
        });
      }
    } catch {
    }
    try {
      await getPrimaryAdminDb();
      for (const entry of getAdminDbEntries()) {
        await entry.db.collection("users").doc(targetUid).delete().then(() => {
          firestoreDeleted = true;
        }).catch(() => {
        });
      }
    } catch {
    }
    activeAccountSessions.delete(targetUid);
    activeGameSessions.delete(targetUid);
    playersMonitorStore.delete(targetUid);
    playersWalletStore.delete(targetUid);
    playersBetsStore.delete(targetUid);
    persistPlayersMonitorSync();
    persistPlayersWalletSync();
    persistPlayersBetsSync();
    ensurePhoneRegistrySeeded();
    let phoneCleared = false;
    for (const [k, entry] of Array.from(phoneAccountRegistry.entries())) {
      if (entry.uid === targetUid) {
        phoneAccountRegistry.delete(k);
        phoneCleared = true;
      }
    }
    if (phoneCleared) persistPhoneRegistrySync();
    broadcastRealtimeEvent("sessionConflict", {
      uid: targetUid,
      newSessionId: "account_deleted",
      reason: "account_deleted"
    });
    res.json({
      ok: true,
      uid: targetUid,
      authDeleted,
      firestoreDeleted,
      phoneCleared,
      ledgerPreserved: true,
      message: `Deleted user account ${targetUid.slice(0, 12)}. Permanent financial ledger entries were preserved for audit records.`
    });
  });
  app.get("/api/admin/payouts", requireFirebaseAuth, requireAdminAuth, (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true, payouts: adminPayoutsStore.slice(0, 120) });
  });
  const SAFE_DOC_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
  app.get("/api/admin/bets", requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const betsMap = /* @__PURE__ */ new Map();
    const playerInfoMap = /* @__PURE__ */ new Map();
    for (const p of playersMonitorStore.values()) {
      playerInfoMap.set(p.uid, {
        name: p.displayName || "SwariBet Player",
        email: p.email,
        phone: p.phoneNumber || ""
      });
    }
    let firestoreAvailable = false;
    try {
      await getPrimaryAdminDb();
      const dbEntries = getAdminDbEntries();
      for (const entry of dbEntries) {
        const usersSnap = await entry.db.collection("users").limit(200).get();
        if (!usersSnap.empty) firestoreAvailable = true;
        for (const uDoc of usersSnap.docs) {
          const ud = uDoc.data();
          const uid = String(ud.uid || uDoc.id);
          if (!playerInfoMap.has(uid)) {
            playerInfoMap.set(uid, {
              name: String(ud.displayName || "SwariBet Player"),
              email: ud.email ? String(ud.email) : void 0,
              phone: String(ud.phoneNumber || "")
            });
          }
          try {
            const betsSnap = await entry.db.collection("users").doc(uid).collection("bets").limit(100).get();
            const pInfo = playerInfoMap.get(uid) || { name: "SwariBet Player", phone: "" };
            for (const bDoc of betsSnap.docs) {
              const bd = bDoc.data();
              const betId = String(bd.id || bDoc.id);
              const override = adminBetOverridesStore.get(`${uid}:${betId}`);
              if (override?.deleted) continue;
              const createdAtVal = bd.createdAt;
              const createdAtMs = createdAtVal && typeof createdAtVal.toMillis === "function" ? createdAtVal.toMillis() : Date.now();
              const rawStatus = String(override?.status || bd.status || "open");
              const status = rawStatus === "won" || rawStatus === "lost" || rawStatus === "cashed_out" ? rawStatus : "open";
              const rawType = String(bd.type || "single");
              const type = rawType === "multi" || rawType === "jackpot" ? rawType : "single";
              betsMap.set(`${uid}:${betId}`, {
                betId,
                uid,
                playerName: pInfo.name,
                playerEmail: pInfo.email,
                playerPhone: pInfo.phone,
                ticketCode: String(bd.ticketCode || betId.slice(-8)).slice(0, 24),
                type,
                selections: Array.isArray(bd.selections) ? bd.selections : [],
                stake: Number(bd.stake) || 0,
                totalOdds: Number(bd.totalOdds) || 1,
                potentialWin: Number(bd.potentialWin) || 0,
                status,
                placedAt: String(bd.placedAt || ""),
                createdAtMs,
                manualOverride: Boolean(override && !override.deleted),
                source: "firestore"
              });
            }
          } catch {
          }
        }
      }
    } catch {
    }
    for (const meta of betMetadataStore.values()) {
      const key = `${meta.uid}:${meta.betId}`;
      const override = adminBetOverridesStore.get(key);
      if (override?.deleted || betsMap.has(key)) continue;
      const pInfo = playerInfoMap.get(meta.uid) || { name: "SwariBet Player", phone: "" };
      const totalOdds = Number(
        meta.legs.reduce((acc, l) => acc * (Number(l.odds) || 1), 1).toFixed(2)
      );
      const rawStatus = String(override?.status || "open");
      const status = rawStatus === "won" || rawStatus === "lost" || rawStatus === "cashed_out" ? rawStatus : "open";
      betsMap.set(key, {
        betId: meta.betId,
        uid: meta.uid,
        playerName: pInfo.name,
        playerEmail: pInfo.email,
        playerPhone: pInfo.phone,
        ticketCode: meta.ticketCode,
        type: meta.type,
        selections: meta.legs.map((l) => ({
          matchLabel: l.matchLabel,
          marketLabel: l.marketLabel,
          pickLabel: l.pickLabel,
          odds: l.odds
        })),
        stake: 0,
        totalOdds,
        potentialWin: 0,
        status,
        placedAt: formatNairobiDateTime(meta.createdAt || Date.now()),
        createdAtMs: meta.createdAt || Date.now(),
        manualOverride: Boolean(override && !override.deleted),
        source: "server_meta"
      });
    }
    const bets = Array.from(betsMap.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
    res.json({ ok: true, firestoreAvailable, bets });
  });
  app.patch("/api/admin/bets/:uid/:betId", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const authUser = req.authUser;
    const targetUid = String(req.params.uid || "").trim();
    const betId = String(req.params.betId || "").trim();
    if (!SAFE_DOC_ID_RE.test(targetUid) || !SAFE_DOC_ID_RE.test(betId)) {
      res.status(400).json({ ok: false, error: "Invalid player UID or bet ID." });
      return;
    }
    const nextStatusRaw = String(req.body?.status || "").trim();
    if (!["open", "won", "lost", "cashed_out"].includes(nextStatusRaw)) {
      res.status(400).json({ ok: false, error: "Status must be open, won, lost, or cashed_out." });
      return;
    }
    const nextStatus = nextStatusRaw;
    const prevStatusRaw = String(req.body?.previousStatus || "open").trim();
    const adjustWallet = req.body?.adjustWallet === true;
    const potentialWin = Math.max(0, Number(req.body?.potentialWin) || 0);
    const ticketCode = String(req.body?.ticketCode || betId.slice(-8)).slice(0, 24);
    const note = String(req.body?.note || "").trim().slice(0, 140);
    adminBetOverridesStore.set(`${targetUid}:${betId}`, {
      uid: targetUid,
      betId,
      ticketCode,
      status: nextStatus,
      deleted: false,
      note: note || `Admin set ticket ${ticketCode} to ${nextStatus.toUpperCase()}.`,
      adminEmail: authUser.email,
      updatedAtMs: Date.now()
    });
    schedulePersistStores();
    let firestoreUpdated = false;
    try {
      const { FieldValue } = await import("firebase-admin/firestore");
      await getPrimaryAdminDb();
      const dbEntries = getAdminDbEntries();
      for (const entry of dbEntries) {
        try {
          const betRef = entry.db.collection("users").doc(targetUid).collection("bets").doc(betId);
          const snap = await betRef.get();
          if (snap.exists) {
            await betRef.update({
              status: nextStatus,
              updatedAt: FieldValue.serverTimestamp()
            });
            firestoreUpdated = true;
          }
        } catch {
        }
      }
    } catch {
    }
    const mon = playersMonitorStore.get(targetUid);
    if (mon && Array.isArray(mon.recentBets)) {
      mon.recentBets = mon.recentBets.map(
        (rb) => rb.ticketCode === ticketCode ? { ...rb, status: nextStatus } : rb
      );
      mon.openBetsCount = mon.recentBets.filter((rb) => rb.status === "open").length;
      mon.updatedAtIso = (/* @__PURE__ */ new Date()).toISOString();
      playersMonitorStore.set(targetUid, mon);
      persistPlayersMonitorSync();
    }
    let walletDelta = 0;
    if (adjustWallet && potentialWin > 0 && prevStatusRaw !== nextStatus) {
      if (nextStatus === "won" && prevStatusRaw !== "won") {
        walletDelta = potentialWin;
      } else if (prevStatusRaw === "won" && nextStatus !== "won") {
        walletDelta = -potentialWin;
      }
      if (walletDelta !== 0) {
        const adjId = `adj_bet_${betId}_${Date.now().toString(36)}`;
        applyServerWalletChange({
          uid: targetUid,
          delta: Number(walletDelta.toFixed(2)),
          kind: "real",
          label: walletDelta > 0 ? `Admin Marked Won: ${ticketCode}` : `Admin Reversed Win: ${ticketCode}`,
          opId: adjId,
          status: "synced",
          adminAdjustment: {
            id: adjId,
            uid: targetUid,
            kind: "real",
            delta: Number(walletDelta.toFixed(2)),
            note: note || `Admin changed ${ticketCode} (${prevStatusRaw} \u2192 ${nextStatus}).`,
            adminEmail: authUser.email || "admin",
            createdAtIso: (/* @__PURE__ */ new Date()).toISOString(),
            appliedToFirestore: false
          }
        });
      }
    }
    if (nextStatus === "lost" && prevStatusRaw !== "lost") {
      const stakeVal = Math.max(0, Number(req.body?.stake) || 0);
      void walletLedger.settleBetLoss({
        uid: targetUid,
        stake: stakeVal,
        betId: `bet_${betId}`,
        reason: note || `Settled losing bet ${ticketCode} (stake retained, zero payout).`,
        actor: authUser.email || "admin"
      });
    }
    broadcastRealtimeEvent("betUpdated", {
      uid: targetUid,
      betId,
      ticketCode,
      status: nextStatus,
      deleted: false
    });
    res.json({
      ok: true,
      betId,
      uid: targetUid,
      status: nextStatus,
      walletDelta,
      firestoreUpdated,
      message: `Ticket ${ticketCode} updated to ${nextStatus.toUpperCase()}${walletDelta !== 0 ? ` (wallet ${walletDelta > 0 ? "+" : ""}KES ${walletDelta.toLocaleString()})` : ""}.`
    });
  });
  app.delete("/api/admin/bets/:uid/:betId", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const authUser = req.authUser;
    const targetUid = String(req.params.uid || "").trim();
    const betId = String(req.params.betId || "").trim();
    if (!SAFE_DOC_ID_RE.test(targetUid) || !SAFE_DOC_ID_RE.test(betId)) {
      res.status(400).json({ ok: false, error: "Invalid player UID or bet ID." });
      return;
    }
    const refundStake = req.body?.refundStake === true || req.query.refundStake === "true";
    const stake = Math.max(0, Number(req.body?.stake ?? req.query.stake) || 0);
    const ticketCode = String(req.body?.ticketCode || req.query.ticketCode || betId.slice(-8)).slice(0, 24);
    betMetadataStore.delete(`${targetUid}:${betId}`);
    adminBetOverridesStore.set(`${targetUid}:${betId}`, {
      uid: targetUid,
      betId,
      ticketCode,
      status: "lost",
      deleted: true,
      note: `Deleted by admin ${authUser.email || ""}.`,
      adminEmail: authUser.email,
      updatedAtMs: Date.now()
    });
    schedulePersistStores();
    let firestoreDeleted = false;
    try {
      await getPrimaryAdminDb();
      const dbEntries = getAdminDbEntries();
      for (const entry of dbEntries) {
        try {
          await entry.db.collection("users").doc(targetUid).collection("bets").doc(betId).delete();
          await entry.db.collection("users").doc(targetUid).collection("betMeta").doc(betId).delete().catch(() => {
          });
          firestoreDeleted = true;
        } catch {
        }
      }
    } catch {
    }
    const mon = playersMonitorStore.get(targetUid);
    if (mon && Array.isArray(mon.recentBets)) {
      mon.recentBets = mon.recentBets.filter((rb) => rb.ticketCode !== ticketCode);
      mon.totalBetsCount = Math.max(0, (mon.totalBetsCount || 0) - 1);
      mon.openBetsCount = mon.recentBets.filter((rb) => rb.status === "open").length;
      mon.updatedAtIso = (/* @__PURE__ */ new Date()).toISOString();
      playersMonitorStore.set(targetUid, mon);
      persistPlayersMonitorSync();
    }
    let refundedAmount = 0;
    if (refundStake && stake > 0) {
      refundedAmount = Number(stake.toFixed(2));
      const adjId = `adj_del_${betId}_${Date.now().toString(36)}`;
      applyServerWalletChange({
        uid: targetUid,
        delta: refundedAmount,
        kind: "real",
        label: `Admin Refund (Deleted Ticket ${ticketCode})`,
        opId: adjId,
        status: "synced",
        isRefund: true,
        adminAdjustment: {
          id: adjId,
          uid: targetUid,
          kind: "real",
          delta: refundedAmount,
          note: `Stake refunded after deleting ticket ${ticketCode}.`,
          adminEmail: authUser.email || "admin",
          createdAtIso: (/* @__PURE__ */ new Date()).toISOString(),
          appliedToFirestore: false
        }
      });
    }
    broadcastRealtimeEvent("betUpdated", {
      uid: targetUid,
      betId,
      ticketCode,
      deleted: true
    });
    res.json({
      ok: true,
      betId,
      uid: targetUid,
      firestoreDeleted,
      refundedAmount,
      message: `Ticket ${ticketCode} deleted${refundedAmount > 0 ? ` and KES ${refundedAmount.toLocaleString()} refunded.` : "."}`
    });
  });
  app.post("/api/admin/players/:uid/payout", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const authUser = req.authUser;
    const targetUid = String(req.params.uid || "").trim();
    if (!targetUid) {
      res.status(400).json({ ok: false, error: "Missing client UID." });
      return;
    }
    const amount = Number(req.body?.amount);
    const currency = String(req.body?.currency || "KES").trim().toUpperCase().slice(0, 8) || "KES";
    const countryCode = String(req.body?.countryCode || "KE").trim().toUpperCase().slice(0, 8) || "KE";
    const channelRaw = String(req.body?.channel || "bank").trim().toLowerCase();
    const channel = channelRaw === "mobile_money" || channelRaw === "paybill" || channelRaw === "till" || channelRaw === "manual_bank" ? channelRaw : "bank";
    const providerRaw = String(req.body?.provider || "auto").trim().toLowerCase();
    const recipientName = String(req.body?.recipientName || "").trim().slice(0, 80);
    const accountNumber = String(req.body?.accountNumber || "").trim().slice(0, 80);
    const bankCode = String(req.body?.bankCode || "").trim().slice(0, 40);
    const bankName = String(req.body?.bankName || "").trim().slice(0, 80);
    const network = String(req.body?.network || "").trim().slice(0, 40);
    const reason = String(req.body?.reason || "SWARI SHOP Payout").trim().slice(0, 120);
    const deductFromRealBalance = req.body?.deductFromRealBalance !== false;
    if (!Number.isFinite(amount) || amount < 10 || amount > 5e7) {
      res.status(400).json({ ok: false, error: "Amount must be between 10 and 50,000,000." });
      return;
    }
    if (!recipientName || !accountNumber) {
      res.status(400).json({
        ok: false,
        error: "Provide recipient full name and Bank Account / Mobile Money / Till number."
      });
      return;
    }
    const wallet = getOrInitServerWallet(targetUid);
    if (deductFromRealBalance && wallet.realBalance < amount) {
      res.status(400).json({
        ok: false,
        error: `Insufficient Real Balance (${currency} ${wallet.realBalance.toLocaleString()}). Fake/promo chips (${wallet.fakeBalance.toLocaleString()}) cannot be paid to real banks.`
      });
      return;
    }
    const reference = `SWARIADM${Date.now().toString(36).toUpperCase()}${crypto7.randomBytes(2).toString("hex").toUpperCase()}`;
    let usedProvider = providerRaw;
    let status = "pending";
    let receiptNumber;
    let resultMessage = "";
    try {
      if (channel === "manual_bank" || providerRaw === "manual_bank") {
        usedProvider = "manual_bank";
        status = "completed";
        receiptNumber = bankCode || `BNK-${Date.now().toString(36).toUpperCase()}`;
        resultMessage = `Recorded direct bank/manual transfer (${receiptNumber}) of ${currency} ${amount.toLocaleString()} to ${recipientName} (${accountNumber}).`;
      } else {
        const cfg = resolvePaymentConfig(
          "withdraw",
          providerRaw && providerRaw !== "auto" ? providerRaw : void 0
        );
        usedProvider = cfg.provider;
        const payoutKey = cfg.secretKey || cfg.apiKey;
        if (!cfg.withdrawConfigured || !payoutKey) {
          res.status(503).json({
            ok: false,
            error: "No active automated Payout Gateway is configured. Configure Paystack, SasaPay, Daraja, Custom Gateway, or choose Direct Manual Bank Transfer."
          });
          return;
        }
        if (cfg.provider === "paystack") {
          const recipType = channel === "bank" ? currency === "GHS" ? "ghipss" : currency === "ZAR" ? "basa" : currency === "KES" ? "kepss" : "nuban" : "mobile_money";
          const effectiveBankCode = bankCode || (channel === "mobile_money" ? countryCode === "KE" ? "MPESA" : (network || "MTN").toUpperCase() : "");
          if (channel === "bank" && !effectiveBankCode) {
            res.status(400).json({
              ok: false,
              error: "Enter the Paystack Bank Code (e.g. 011, 058 for Nigeria; bank SWIFT/branch code) for bank transfers."
            });
            return;
          }
          const recipRes = await fetch(`${cfg.baseUrl}/transferrecipient`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${cfg.secretKey}`,
              "Content-Type": "application/json",
              Accept: "application/json"
            },
            body: JSON.stringify({
              type: recipType,
              name: recipientName,
              account_number: accountNumber,
              bank_code: effectiveBankCode,
              currency
            }),
            signal: AbortSignal.timeout(15e3)
          });
          const recipData = await recipRes.json().catch(() => ({}));
          if (!recipRes.ok || !recipData.status || !recipData.data?.recipient_code) {
            res.status(recipRes.status >= 400 ? recipRes.status : 502).json({
              ok: false,
              error: recipData.message || "Paystack could not register recipient account."
            });
            return;
          }
          const txRes = await fetch(`${cfg.baseUrl}${cfg.withdrawPath || "/transfer"}`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${cfg.secretKey}`,
              "Content-Type": "application/json",
              Accept: "application/json"
            },
            body: JSON.stringify({
              source: "balance",
              amount: Math.round(amount * 100),
              currency,
              recipient: recipData.data.recipient_code,
              reference,
              reason
            }),
            signal: AbortSignal.timeout(15e3)
          });
          const txData = await txRes.json().catch(() => ({}));
          if (!txRes.ok || !txData.status) {
            res.status(txRes.status >= 400 ? txRes.status : 502).json({
              ok: false,
              error: txData.message || "Paystack bank transfer failed."
            });
            return;
          }
          status = String(txData.data?.status).toLowerCase() === "success" ? "completed" : "pending";
          receiptNumber = txData.data?.transfer_code || reference;
          resultMessage = txData.message || `Paystack ${channel.toUpperCase()} payout submitted (${receiptNumber}).`;
        } else {
          const resolvedPhone = normalizeInternationalPhone(accountNumber, countryCode, currency);
          if (!resolvedPhone) {
            res.status(400).json({
              ok: false,
              error: `${cfg.label} requires a valid phone number, or use Paystack / Manual Bank for bank accounts.`
            });
            return;
          }
          if (cfg.provider === "sasapay") {
            const effectiveMerchantCode = (cfg.defaultMerchantType === "till" ? cfg.tillCode || cfg.paybillCode : cfg.paybillCode || cfg.tillCode) || cfg.merchantCode;
            const sasaV1Base = resolveSasaPayApiV1Base(cfg.baseUrl);
            const tok = await getSasaPayToken(cfg.baseUrl, cfg.apiKey, cfg.secretKey, false);
            const spRes = await fetch(`${sasaV1Base}${cfg.withdrawPath}`, {
              method: "POST",
              headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json", Accept: "application/json" },
              body: JSON.stringify({
                MerchantCode: effectiveMerchantCode,
                MerchantTransactionReference: reference,
                Amount: amount.toFixed(2),
                Currency: "KES",
                ReceiverNumber: resolvedPhone.digits,
                Channel: "63902",
                Reason: reason,
                CallBackURL: cfg.callbackUrl
              }),
              signal: AbortSignal.timeout(15e3)
            });
            const spJson = await spRes.json().catch(() => ({}));
            if (!spRes.ok || spJson.status === false || spJson.ResponseCode && spJson.ResponseCode !== "0") {
              res.status(502).json({
                ok: false,
                error: spJson.detail || spJson.message || "SasaPay admin payout failed."
              });
              return;
            }
            receiptNumber = spJson.B2CRequestID || reference;
            resultMessage = spJson.detail || `SasaPay payout submitted to ${resolvedPhone.e164}.`;
          } else {
            res.status(400).json({
              ok: false,
              error: `Direct admin bank payouts work best with Paystack, SasaPay, or Manual Bank Receipt.`
            });
            return;
          }
        }
      }
      const mon = playersMonitorStore.get(targetUid);
      const payoutRec = {
        id: reference,
        uid: targetUid,
        playerName: mon?.displayName || recipientName,
        amount: Number(amount.toFixed(2)),
        currency,
        countryCode,
        channel,
        provider: usedProvider,
        recipientName,
        accountNumber,
        ...bankCode ? { bankCode } : {},
        ...bankName ? { bankName } : {},
        status,
        reference,
        receiptNumber,
        note: reason,
        adminEmail: authUser.email || "admin",
        deductedFromRealBalance: deductFromRealBalance,
        createdAtIso: (/* @__PURE__ */ new Date()).toISOString()
      };
      adminPayoutsStore = [payoutRec, ...adminPayoutsStore].slice(0, 500);
      persistAdminPayoutsSync();
      let updatedWallet = wallet;
      if (deductFromRealBalance) {
        updatedWallet = applyServerWalletChange({
          uid: targetUid,
          delta: -Number(amount.toFixed(2)),
          kind: "real",
          label: `Bank/Mobile Payout (${channel.toUpperCase()} \xB7 ${accountNumber})`,
          opId: `payout_${reference}`,
          status: "synced",
          isWithdrawal: true,
          adminAdjustment: {
            id: `adj_${reference}`,
            uid: targetUid,
            kind: "real",
            delta: -Number(amount.toFixed(2)),
            note: `Payout to ${bankName || channel.toUpperCase()} ${accountNumber} (${receiptNumber || reference})`,
            adminEmail: authUser.email || "admin",
            createdAtIso: payoutRec.createdAtIso,
            appliedToFirestore: false
          }
        });
      }
      res.json({
        ok: true,
        payout: payoutRec,
        wallet: updatedWallet,
        message: resultMessage
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : "Admin bank payout failed."
      });
    }
  });
  const CRASH_VIEWER_TTL_MS = 12e3;
  const crashRoomViewers = /* @__PURE__ */ new Map();
  const crashRoundBetsStore = /* @__PURE__ */ new Map();
  const crashActiveRoundKeyByGame = /* @__PURE__ */ new Map();
  const crashPrevRoundSummaryByGame = /* @__PURE__ */ new Map();
  const crashTopWinsByGame = /* @__PURE__ */ new Map();
  const crashTopWinsFile = path8.join(dataDir, "crash_top_wins.json");
  try {
    if (fs8.existsSync(crashTopWinsFile)) {
      const parsed = JSON.parse(fs8.readFileSync(crashTopWinsFile, "utf8"));
      if (parsed && typeof parsed === "object") {
        for (const [gId, list] of Object.entries(parsed)) {
          if (gId && Array.isArray(list)) {
            crashTopWinsByGame.set(
              gId,
              list.filter((x) => x && typeof x.winAmount === "number" && x.winAmount > 0).slice(0, 40)
            );
          }
        }
      }
    }
  } catch {
  }
  function persistCrashTopWinsSync() {
    try {
      if (!fs8.existsSync(dataDir)) fs8.mkdirSync(dataDir, { recursive: true });
      const out = {};
      for (const [gId, list] of crashTopWinsByGame.entries()) {
        out[gId] = list.slice(0, 40);
      }
      fs8.writeFileSync(crashTopWinsFile, JSON.stringify(out, null, 2));
    } catch {
    }
  }
  function sanitizeViewerId(raw) {
    return String(raw || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
  }
  function touchCrashViewer(gameId, viewerId) {
    const cleanGame = String(gameId || "").trim().slice(0, 60);
    const cleanViewer = sanitizeViewerId(viewerId);
    if (!cleanGame || !cleanViewer) return;
    let map = crashRoomViewers.get(cleanGame);
    if (!map) {
      map = /* @__PURE__ */ new Map();
      crashRoomViewers.set(cleanGame, map);
    }
    const now = Date.now();
    map.set(cleanViewer, now);
    if (map.size > 50) {
      for (const [vid, ts] of map.entries()) {
        if (now - ts > CRASH_VIEWER_TTL_MS) map.delete(vid);
      }
    }
  }
  function removeCrashViewer(gameId, viewerId) {
    const cleanGame = String(gameId || "").trim().slice(0, 60);
    const cleanViewer = sanitizeViewerId(viewerId);
    if (!cleanGame || !cleanViewer) return;
    crashRoomViewers.get(cleanGame)?.delete(cleanViewer);
  }
  function getCrashOnlineCount(gameId) {
    const map = crashRoomViewers.get(gameId);
    if (!map) return 0;
    const now = Date.now();
    for (const [vid, ts] of map.entries()) {
      if (now - ts > CRASH_VIEWER_TTL_MS) {
        map.delete(vid);
      }
    }
    return map.size;
  }
  function summarizeCrashRoundEntries(entries, viewerId = "", actorKey = "") {
    let cashedOutCount = 0;
    let totalWinKes = 0;
    for (const e of entries) {
      if (e.cashedOutAt !== null) {
        cashedOutCount += 1;
        totalWinKes += Number(e.winAmount ?? Math.round(e.stake * e.cashedOutAt)) || 0;
      }
    }
    const sorted = [...entries].sort((a, b) => {
      const aMine = Boolean(actorKey && a.actorKey === actorKey || viewerId && a.viewerId === viewerId);
      const bMine = Boolean(actorKey && b.actorKey === actorKey || viewerId && b.viewerId === viewerId);
      if (aMine !== bMine) return aMine ? -1 : 1;
      const aWon = a.cashedOutAt !== null ? 1 : 0;
      const bWon = b.cashedOutAt !== null ? 1 : 0;
      if (aWon !== bWon) return bWon - aWon;
      if (b.stake !== a.stake) return b.stake - a.stake;
      return b.placedAtMs - a.placedAtMs;
    });
    const bets = sorted.slice(0, 150).map((e) => ({
      id: e.id,
      label: e.label,
      avatarIdx: e.avatarIdx,
      panel: e.panel,
      stake: e.stake,
      cashedOutAt: e.cashedOutAt,
      winAmount: e.winAmount,
      isFreeBet: e.isFreeBet,
      isYou: Boolean(actorKey && e.actorKey === actorKey || viewerId && e.viewerId === viewerId)
    }));
    return {
      totalBets: entries.length,
      cashedOutCount,
      totalWinKes: Math.round(totalWinKes * 100) / 100,
      bets
    };
  }
  function buildCrashLiveRoomSnapshot(gameId, roundKey, viewerId = "", actorKey = "") {
    const prevKey = crashActiveRoundKeyByGame.get(gameId);
    if (prevKey && prevKey !== roundKey) {
      const prevMap = crashRoundBetsStore.get(prevKey);
      const prevEntries = prevMap ? Array.from(prevMap.values()) : [];
      const prevSummary = summarizeCrashRoundEntries(prevEntries);
      crashPrevRoundSummaryByGame.set(gameId, {
        roundKey: prevKey,
        crashPoint: casinoEngine.verifyCrashedRound(prevKey),
        totalBets: prevSummary.totalBets,
        cashedOutCount: prevSummary.cashedOutCount,
        totalWinKes: prevSummary.totalWinKes,
        bets: prevSummary.bets.map(({ isYou: _drop, ...rest }) => rest)
      });
      const prefix = `${gameId}:`;
      for (const rk of Array.from(crashRoundBetsStore.keys())) {
        if (rk.startsWith(prefix) && rk !== roundKey && rk !== prevKey) {
          crashRoundBetsStore.delete(rk);
        }
      }
    }
    crashActiveRoundKeyByGame.set(gameId, roundKey);
    const activeMap = crashRoundBetsStore.get(roundKey);
    const activeEntries = activeMap ? Array.from(activeMap.values()) : [];
    const activeSummary = summarizeCrashRoundEntries(activeEntries, viewerId, actorKey);
    const onlineCount = Math.max(getCrashOnlineCount(gameId), activeEntries.length > 0 ? new Set(activeEntries.map((e) => e.actorKey)).size : 0);
    const storedPrev = crashPrevRoundSummaryByGame.get(gameId) || null;
    if (storedPrev && storedPrev.crashPoint === null) {
      storedPrev.crashPoint = casinoEngine.verifyCrashedRound(storedPrev.roundKey);
    }
    const topWins = (crashTopWinsByGame.get(gameId) || []).slice(0, 25);
    return {
      onlineCount,
      totalBets: activeSummary.totalBets,
      cashedOutCount: activeSummary.cashedOutCount,
      totalWinKes: activeSummary.totalWinKes,
      bets: activeSummary.bets,
      previousRound: storedPrev ? {
        roundKey: storedPrev.roundKey,
        crashPoint: storedPrev.crashPoint,
        totalBets: storedPrev.totalBets,
        cashedOutCount: storedPrev.cashedOutCount,
        totalWinKes: storedPrev.totalWinKes,
        bets: storedPrev.bets.slice(0, 150)
      } : null,
      topWins
    };
  }
  async function resolveCrashActor(req) {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const viewerId = sanitizeViewerId(body.viewerId || req.query.viewerId);
    const requestedName = typeof body.displayName === "string" ? body.displayName : void 0;
    const authHeader = String(req.headers.authorization || "");
    if (authHeader.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim();
      if (token) {
        try {
          const verified = await verifyFirebaseIdToken(token);
          if (verified?.uid) {
            return {
              actorKey: `u:${verified.uid}`,
              viewerId,
              label: maskPlayerAuthor(verified.uid, verified.email, requestedName)
            };
          }
        } catch {
        }
      }
    }
    const cleanReq = String(requestedName || "").replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 24);
    const vKey = viewerId || "anon";
    return {
      actorKey: `v:${vKey}`,
      viewerId,
      label: cleanReq && !cleanReq.includes("@") ? cleanReq : `swari_${vKey.slice(-4)}`
    };
  }
  app.get("/api/casino/public-config", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true, config: casinoEngine.getPublicConfig() });
  });
  app.get("/api/crash/public-state/:gameId", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const gameId = String(req.params.gameId || "aviator").trim().slice(0, 60);
    const viewerId = sanitizeViewerId(req.query.viewerId);
    if (viewerId) {
      touchCrashViewer(gameId, viewerId);
    }
    const state = casinoEngine.getPublicCrashState(gameId);
    const liveRoom = buildCrashLiveRoomSnapshot(gameId, state.roundKey, viewerId);
    res.json({ ...state, liveRoom });
  });
  app.post("/api/crash/presence", express.text({ type: "text/plain", limit: "4kb" }), (req, res) => {
    let payload = {};
    if (typeof req.body === "string") {
      try {
        payload = JSON.parse(req.body);
      } catch {
        payload = {};
      }
    } else if (req.body && typeof req.body === "object") {
      payload = req.body;
    }
    const gameId = String(payload.gameId || "").trim().slice(0, 60);
    const viewerId = sanitizeViewerId(payload.viewerId);
    const leave = Boolean(payload.leave);
    if (gameId && viewerId) {
      if (leave) {
        removeCrashViewer(gameId, viewerId);
      } else {
        touchCrashViewer(gameId, viewerId);
      }
    }
    res.json({ ok: true, onlineCount: gameId ? getCrashOnlineCount(gameId) : 0 });
  });
  app.post("/api/crash/live-bet", async (req, res) => {
    const gameId = String(req.body?.gameId || "").trim().slice(0, 60);
    const roundKey = String(req.body?.roundKey || "").trim().slice(0, 120);
    const panel = Number(req.body?.panel) === 2 ? 2 : 1;
    const stake = Math.round((Number(req.body?.stake) || 0) * 100) / 100;
    const avatarRaw = Number(req.body?.avatarIdx);
    const avatarIdx = Number.isFinite(avatarRaw) ? Math.abs(Math.floor(avatarRaw)) % 12 : 0;
    const isFreeBet = Boolean(req.body?.isFreeBet);
    if (!gameId || !roundKey || !Number.isFinite(stake) || stake <= 0 || stake > 5e6) {
      res.status(400).json({ ok: false, error: "Invalid crash live-bet payload." });
      return;
    }
    const { actorKey, viewerId, label } = await resolveCrashActor(req);
    if (viewerId) touchCrashViewer(gameId, viewerId);
    let roundMap = crashRoundBetsStore.get(roundKey);
    if (!roundMap) {
      roundMap = /* @__PURE__ */ new Map();
      crashRoundBetsStore.set(roundKey, roundMap);
    }
    const entryKey = `${actorKey}:${panel}`;
    const existing = roundMap.get(entryKey);
    const entry = {
      id: `${roundKey}:${actorKey}:${panel}`,
      gameId,
      roundKey,
      actorKey,
      viewerId,
      label,
      avatarIdx,
      panel,
      stake,
      cashedOutAt: existing?.cashedOutAt ?? null,
      winAmount: existing?.winAmount ?? null,
      isFreeBet,
      placedAtMs: existing?.placedAtMs ?? Date.now(),
      cashedOutAtMs: existing?.cashedOutAtMs ?? null
    };
    roundMap.set(entryKey, entry);
    broadcastRealtimeEvent("crashLiveRoom", { gameId, roundKey });
    res.json({ ok: true, id: entry.id, totalBets: roundMap.size });
  });
  app.post("/api/crash/live-bet/cancel", async (req, res) => {
    const gameId = String(req.body?.gameId || "").trim().slice(0, 60);
    const roundKey = String(req.body?.roundKey || "").trim().slice(0, 120);
    const panel = Number(req.body?.panel) === 2 ? 2 : 1;
    if (!gameId || !roundKey) {
      res.status(400).json({ ok: false, error: "Missing gameId or roundKey." });
      return;
    }
    const { actorKey, viewerId } = await resolveCrashActor(req);
    if (viewerId) touchCrashViewer(gameId, viewerId);
    const roundMap = crashRoundBetsStore.get(roundKey);
    if (roundMap) {
      roundMap.delete(`${actorKey}:${panel}`);
      broadcastRealtimeEvent("crashLiveRoom", { gameId, roundKey });
    }
    res.json({ ok: true, totalBets: roundMap ? roundMap.size : 0 });
  });
  app.post("/api/crash/live-cashout", async (req, res) => {
    const gameId = String(req.body?.gameId || "").trim().slice(0, 60);
    const roundKey = String(req.body?.roundKey || "").trim().slice(0, 120);
    const panel = Number(req.body?.panel) === 2 ? 2 : 1;
    const mult = Math.max(1.01, Math.min(3e4, Number(req.body?.mult) || 1.01));
    const stake = Math.max(0, Math.round((Number(req.body?.stake) || 0) * 100) / 100);
    const winAmount = Math.max(0, Math.round((Number(req.body?.winAmount) || stake * mult) * 100) / 100);
    const avatarRaw = Number(req.body?.avatarIdx);
    const avatarIdx = Number.isFinite(avatarRaw) ? Math.abs(Math.floor(avatarRaw)) % 12 : 0;
    if (!gameId || !roundKey || stake <= 0 || winAmount <= 0) {
      res.status(400).json({ ok: false, error: "Invalid crash live-cashout payload." });
      return;
    }
    const { actorKey, viewerId, label } = await resolveCrashActor(req);
    if (viewerId) touchCrashViewer(gameId, viewerId);
    let roundMap = crashRoundBetsStore.get(roundKey);
    if (!roundMap) {
      roundMap = /* @__PURE__ */ new Map();
      crashRoundBetsStore.set(roundKey, roundMap);
    }
    const entryKey = `${actorKey}:${panel}`;
    const existing = roundMap.get(entryKey);
    const now = Date.now();
    const updated = {
      id: `${roundKey}:${actorKey}:${panel}`,
      gameId,
      roundKey,
      actorKey,
      viewerId,
      label: existing?.label || label,
      avatarIdx: existing?.avatarIdx ?? avatarIdx,
      panel,
      stake: existing?.stake || stake,
      cashedOutAt: Number(mult.toFixed(2)),
      winAmount,
      isFreeBet: existing?.isFreeBet ?? false,
      placedAtMs: existing?.placedAtMs ?? now,
      cashedOutAtMs: now
    };
    roundMap.set(entryKey, updated);
    const prevTop = crashTopWinsByGame.get(gameId) || [];
    const winEntry = {
      id: `tw_${roundKey}_${actorKey}_${panel}`,
      gameId,
      label: updated.label,
      avatarIdx: updated.avatarIdx,
      stake: updated.stake,
      mult: Number(mult.toFixed(2)),
      winAmount,
      recordedAtMs: now
    };
    const mergedTop = [winEntry, ...prevTop.filter((w) => w.id !== winEntry.id)].sort((a, b) => b.winAmount - a.winAmount).slice(0, 40);
    crashTopWinsByGame.set(gameId, mergedTop);
    persistCrashTopWinsSync();
    broadcastRealtimeEvent("crashLiveRoom", { gameId, roundKey });
    res.json({ ok: true, id: updated.id, winAmount });
  });
  app.post("/api/crash/verify-round", (req, res) => {
    const roundKey = String(req.body?.roundKey || "").trim().slice(0, 120);
    if (!roundKey) {
      res.status(400).json({ ok: false, error: "Missing roundKey." });
      return;
    }
    const crashPoint = casinoEngine.verifyCrashedRound(roundKey);
    if (crashPoint === null) {
      res.status(404).json({ ok: false, error: "Round not finished yet or unknown." });
      return;
    }
    res.json({ ok: true, roundKey, crashPoint });
  });
  app.post("/api/casino/outcome", (req, res) => {
    const gameId = String(req.body?.gameId || "").trim().slice(0, 60);
    if (!gameId) {
      res.status(400).json({ ok: false, error: "Missing casino gameId." });
      return;
    }
    const betParams = req.body?.betParams && typeof req.body.betParams === "object" ? req.body.betParams : {};
    const result = casinoEngine.resolveRoundOutcome(gameId, betParams);
    if (!result.ok) {
      res.status(423).json(result);
      return;
    }
    res.json(result);
  });
  app.get("/api/admin/casino-control", requireFirebaseAuth, requireAdminAuth, (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true, snapshot: casinoEngine.getAdminSnapshot() });
  });
  app.put("/api/admin/casino-control", requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const body = req.body || {};
    const snapshot = casinoEngine.updateSettings(
      body
    );
    res.json({ ok: true, snapshot });
  });
  app.post("/api/admin/casino-control/predict", requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const gameId = String(req.body?.gameId || "").trim().slice(0, 60);
    const clear = Boolean(req.body?.clear);
    if (!gameId) {
      res.status(400).json({ ok: false, error: "Missing gameId." });
      return;
    }
    if (clear) {
      casinoEngine.clearForcedPredictions(gameId);
      res.json({ ok: true, snapshot: casinoEngine.getAdminSnapshot() });
      return;
    }
    const payload = req.body?.payload && typeof req.body.payload === "object" ? req.body.payload : {};
    const label = typeof req.body?.label === "string" ? req.body.label : void 0;
    const result = casinoEngine.queueForcedPrediction(gameId, payload, label);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json({ ok: true, result, snapshot: casinoEngine.getAdminSnapshot() });
  });
  const supportChatsFile = path8.join(dataDir, "support_chats.json");
  const supportThreadsStore = /* @__PURE__ */ new Map();
  try {
    if (fs8.existsSync(supportChatsFile)) {
      const parsed = JSON.parse(fs8.readFileSync(supportChatsFile, "utf8"));
      if (Array.isArray(parsed)) {
        for (const t of parsed) {
          if (t?.threadId && Array.isArray(t.messages)) {
            supportThreadsStore.set(t.threadId, t);
          }
        }
      }
    }
  } catch {
  }
  function persistSupportChatsSync() {
    try {
      if (!fs8.existsSync(dataDir)) fs8.mkdirSync(dataDir, { recursive: true });
      fs8.writeFileSync(
        supportChatsFile,
        JSON.stringify(Array.from(supportThreadsStore.values()).slice(-500), null, 2)
      );
    } catch {
    }
  }
  const AI_SUPPORT_AGENTS = {
    odds: {
      name: "Leo \xB7 Sports & Odds AI",
      systemInstruction: "You are Leo, a crisp, helpful Kenyan sportsbook specialist on SwariBet."
    },
    mpesa: {
      name: "Amani \xB7 M-Pesa & Wallet AI",
      systemInstruction: "You are Amani, the SwariBet SasaPay/M-Pesa and wallet specialist."
    },
    casino: {
      name: "Zuri \xB7 Casino & Jackpots AI",
      systemInstruction: "You are Zuri, SwariBet Crash, Casino & All-Games concierge."
    }
  };
  function buildSupportSystemInstruction(channel) {
    const limits = sasaPayStore.getSettings().limits;
    const gameCatalog = CASINO_GAMES.map(
      (g) => `${g.title} (${g.category}, RTP ${g.rtp}, min stake KES ${g.minBet})`
    ).join("; ");
    const baseRole = AI_SUPPORT_AGENTS[channel].systemInstruction;
    return `${baseRole}
Official SwariBet facts (always use these exact values):
- Brand: ${siteConfig.siteName || "SwariBet"} (swaribet.shop), licensed and regulated in Kenya by BCLB under license **BCLB 42098** (18+ only, play responsibly).
- Support email: support@swaribet.shop.
- Payments (SasaPay): M-PESA (NetworkCode 63902), Airtel Money (63903), SasaPay Wallet (0).
- Live limits: Minimum Deposit KES ${limits.minDeposit}, Maximum Deposit KES ${limits.maxDeposit.toLocaleString()}. Minimum Withdrawal KES ${limits.minWithdraw}, Maximum Withdrawal KES ${limits.maxWithdraw.toLocaleString()}.
- Deposits and withdrawals are processed automatically through enabled payment gateways; do not quote internal fee breakdowns unless asked by an admin.
- Sports & Jackpots: Live & pre-match Football, Basketball, Tennis, and Cricket (1X2, Double Chance, BTTS, Over/Under, Accumulators/Multibets settled after the official final whistle), Daily Jackpot, Mega Jackpot, and Virtual Sports Leagues.
- Complete Casino & Crash Games Catalog: ${gameCatalog}.
Keep replies warm, accurate, concise (2\u20134 sentences unless listing games), and never invent games or promise guaranteed winnings. If a player has a stuck payment or needs account-level action, invite them to switch to the **Live Admin Support** tab.`;
  }
  async function resolveSupportCaller(req) {
    const authHeader = req.headers.authorization || "";
    if (authHeader.startsWith("Bearer ")) {
      try {
        const user = await verifyFirebaseIdToken(authHeader.slice(7).trim());
        return {
          threadId: `user_${user.uid}`,
          displayName: String(req.body?.displayName || req.query?.displayName || user.name || "Player").trim().slice(0, 60),
          phoneNumber: user.phoneNumber || String(req.body?.phoneNumber || req.query?.phoneNumber || "").trim().slice(0, 20) || void 0
        };
      } catch {
      }
    }
    const rawGuest = String(req.body?.sessionId || req.query?.sessionId || "").trim().replace(/[^a-zA-Z0-9_-]/g, "");
    if (rawGuest.length >= 6 && rawGuest.length <= 64) {
      return {
        threadId: `guest_${rawGuest}`,
        displayName: String(req.body?.displayName || req.query?.displayName || "Guest Visitor").trim().slice(0, 60),
        phoneNumber: void 0
      };
    }
    return null;
  }
  const AI_CONFIG_FILE = path8.join(DATA_DIR2, "ai_config.json");
  let storedGeminiApiKey = "";
  let storedGeminiUpdatedAtIso = "";
  try {
    if (fs8.existsSync(AI_CONFIG_FILE)) {
      const parsedAi = JSON.parse(fs8.readFileSync(AI_CONFIG_FILE, "utf8"));
      if (typeof parsedAi?.geminiApiKey === "string") {
        storedGeminiApiKey = parsedAi.geminiApiKey.trim();
        storedGeminiUpdatedAtIso = String(parsedAi.updatedAtIso || "");
      }
    }
  } catch {
  }
  function persistAiConfigSync() {
    try {
      if (!fs8.existsSync(DATA_DIR2)) fs8.mkdirSync(DATA_DIR2, { recursive: true });
      const tmp = `${AI_CONFIG_FILE}.${process.pid}.tmp`;
      fs8.writeFileSync(
        tmp,
        JSON.stringify(
          { geminiApiKey: storedGeminiApiKey, updatedAtIso: storedGeminiUpdatedAtIso },
          null,
          2
        ),
        { mode: 384 }
      );
      fs8.renameSync(tmp, AI_CONFIG_FILE);
    } catch {
    }
  }
  function maskGeminiKey(key) {
    const clean = String(key || "").trim();
    if (!clean) return "";
    if (clean.length <= 8) return "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022";
    return `${clean.slice(0, 4)}\u2022\u2022\u2022\u2022${clean.slice(-4)}`;
  }
  function formatGeminiApiError(err, source) {
    const anyErr = err;
    const statusCode = Number(anyErr?.statusCode || anyErr?.status || anyErr?.error?.code || 0);
    let detail = "";
    if (typeof anyErr?.body === "string" && anyErr.body.trim()) {
      try {
        const parsed = JSON.parse(anyErr.body);
        detail = String(parsed?.error?.message || parsed?.message || "").trim();
      } catch {
        detail = anyErr.body.trim().slice(0, 240);
      }
    }
    if (!detail && anyErr?.error?.message) {
      detail = String(anyErr.error.message).trim();
    }
    if (!detail && err instanceof Error && err.message) {
      const cleaned = err.message.replace(/\s*\{\s*"httpMeta"\s*:[\s\S]*$/i, "").trim();
      detail = cleaned || err.message.trim();
    }
    if (!detail) {
      detail = "Gemini API request failed.";
    }
    const lower = detail.toLowerCase();
    const looksLikeBadKey = lower.includes("api key") || lower.includes("api_key_invalid") || lower.includes("invalid key") || statusCode === 401 || statusCode === 403 || statusCode === 400 && source === "admin" && !storedGeminiApiKey.startsWith("AIza") && !storedGeminiApiKey.startsWith("AQ.");
    const hasEnvKey = Boolean(String(process.env.GEMINI_API_KEY || "").trim());
    if (looksLikeBadKey) {
      if (source === "admin" && hasEnvKey) {
        return `Invalid Gemini API key (${statusCode || 400}: ${detail}). Click Clear to use the server GEMINI_API_KEY secret configured in Settings > Secrets.`;
      }
      return `Gemini API key rejected (${statusCode || 400}: ${detail}). Verify your key in Settings > Secrets (or paste a valid Gemini API key).`;
    }
    if (statusCode === 429 || lower.includes("resource_exhausted") || lower.includes("quota")) {
      return `Gemini API quota exceeded (429): ${detail}. Check your key tier in Settings > Secrets.`;
    }
    if (statusCode === 404 || lower.includes("not_found")) {
      return `Gemini model unavailable (404): ${detail}.`;
    }
    return statusCode ? `${statusCode}: ${detail}` : detail;
  }
  async function resolveGeminiApiKey() {
    if (storedGeminiApiKey) {
      return { key: storedGeminiApiKey, source: "admin" };
    }
    const envKey = String(process.env.GEMINI_API_KEY || "").trim();
    if (envKey) {
      return { key: envKey, source: "env" };
    }
    const remote = await readAdminDoc(
      "adminIntegrations",
      "aiConfig"
    ).catch(() => null);
    if (remote?.geminiApiKey && String(remote.geminiApiKey).trim()) {
      storedGeminiApiKey = String(remote.geminiApiKey).trim();
      storedGeminiUpdatedAtIso = String(remote.updatedAtIso || (/* @__PURE__ */ new Date()).toISOString());
      persistAiConfigSync();
      return { key: storedGeminiApiKey, source: "admin" };
    }
    return { key: "", source: "none" };
  }
  app.get("/api/admin/ai-config", requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const resolved = await resolveGeminiApiKey();
    res.json({
      ok: true,
      configured: Boolean(resolved.key),
      source: resolved.source,
      maskedHint: maskGeminiKey(resolved.key),
      updatedAtIso: storedGeminiUpdatedAtIso
    });
  });
  app.put("/api/admin/ai-config", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const authUser = req.authUser;
    let rawKey = typeof req.body?.apiKey === "string" ? req.body.apiKey.trim() : "";
    rawKey = rawKey.replace(/^GEMINI_API_KEY\s*=\s*/i, "").replace(/^['"]+|['"]+$/g, "").trim();
    const clear = Boolean(req.body?.clear);
    if (!clear && (rawKey.length < 16 || rawKey === "MY_GEMINI_API_KEY")) {
      res.status(400).json({ ok: false, error: "Enter a valid Gemini API key (or use Clear to remove)." });
      return;
    }
    storedGeminiApiKey = clear ? "" : rawKey.slice(0, 256);
    storedGeminiUpdatedAtIso = (/* @__PURE__ */ new Date()).toISOString();
    persistAiConfigSync();
    await mirrorAdminDocSet("adminIntegrations", "aiConfig", {
      geminiApiKey: storedGeminiApiKey,
      updatedAtIso: storedGeminiUpdatedAtIso
    }).catch(() => {
    });
    recordFinancialAudit({
      event: "config_updated",
      reference: `AI-${Date.now().toString(36).toUpperCase()}`,
      uid: authUser.uid,
      actorEmail: authUser.email,
      status: clear ? "cleared" : "configured",
      note: clear ? "Cleared Admin Gemini API key." : "Updated Admin Gemini API key (stored server-side only)."
    });
    const resolved = await resolveGeminiApiKey();
    res.json({
      ok: true,
      configured: Boolean(resolved.key),
      source: resolved.source,
      maskedHint: maskGeminiKey(resolved.key),
      updatedAtIso: storedGeminiUpdatedAtIso
    });
  });
  app.post("/api/admin/ai-config/test", requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const resolved = await resolveGeminiApiKey();
    const freeAiStatus = getFreeAiStatus(Boolean(resolved.key));
    if (!freeAiStatus.anyConfigured) {
      res.status(400).json({ ok: false, error: "No AI provider is configured yet." });
      return;
    }
    const result = await generateFreeAiText({
      geminiApiKey: resolved.key,
      prompt: "Reply with OK",
      maxTokens: 32
    });
    if (!result.ok) {
      res.status(502).json({
        ok: false,
        error: result.error || "AI provider test failed.",
        attempts: result.attempts
      });
      return;
    }
    res.json({
      ok: true,
      source: resolved.source,
      provider: result.provider,
      model: result.model,
      reply: (result.text || "OK").trim().slice(0, 80)
    });
  });
  app.post("/api/support/ai", async (req, res) => {
    const channelRaw = String(req.body?.channel || "");
    if (channelRaw !== "odds" && channelRaw !== "mpesa" && channelRaw !== "casino") {
      res.status(400).json({ ok: false, error: "Invalid AI specialist channel." });
      return;
    }
    const text = String(req.body?.text || "").trim().slice(0, 1200);
    if (!text) {
      res.status(400).json({ ok: false, error: "Message cannot be empty." });
      return;
    }
    const { key: apiKey } = await resolveGeminiApiKey();
    if (!getFreeAiStatus(Boolean(apiKey)).anyConfigured) {
      res.status(503).json({
        ok: false,
        error: "AI assistant is currently unavailable. Add a free AI provider in Admin AI Providers or switch to Live Admin Support."
      });
      return;
    }
    const agent = AI_SUPPORT_AGENTS[channelRaw];
    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
    const historyLines = rawHistory.slice(-8).map((m) => {
      const senderLabel = m.sender === "user" ? "Player" : agent.name;
      return `${senderLabel}: ${String(m.text || "").slice(0, 600)}`;
    }).join("\n");
    const promptInput = historyLines ? `${historyLines}
Player: ${text}`.slice(-6e3) : `Player: ${text}`;
    const aiRes = await generateFreeAiText({
      geminiApiKey: apiKey,
      prompt: promptInput,
      systemInstruction: buildSupportSystemInstruction(channelRaw),
      maxTokens: 420
    });
    if (!aiRes.ok) {
      res.status(502).json({
        ok: false,
        error: `AI assistant error: ${aiRes.error || "temporarily unavailable"}`
      });
      return;
    }
    const replyText = aiRes.text?.trim() || "How else can I assist you on SwariBet today?";
    res.json({ ok: true, agentName: agent.name, replyText, provider: aiRes.provider });
  });
  app.get("/api/support/thread", async (req, res) => {
    const caller = await resolveSupportCaller(req);
    if (!caller) {
      res.status(400).json({ ok: false, error: "Missing support session identifier." });
      return;
    }
    const existing = supportThreadsStore.get(caller.threadId) || {
      threadId: caller.threadId,
      displayName: caller.displayName,
      phoneNumber: caller.phoneNumber,
      unreadForAdmin: false,
      updatedAtIso: (/* @__PURE__ */ new Date()).toISOString(),
      messages: []
    };
    res.json({ ok: true, thread: existing });
  });
  app.post("/api/support/message", async (req, res) => {
    const caller = await resolveSupportCaller(req);
    if (!caller) {
      res.status(400).json({ ok: false, error: "Missing support session identifier." });
      return;
    }
    const channelRaw = String(req.body?.channel || "admin");
    const channel = channelRaw === "odds" || channelRaw === "mpesa" || channelRaw === "casino" ? channelRaw : "admin";
    const text = String(req.body?.text || "").trim().slice(0, 1200);
    if (!text) {
      res.status(400).json({ ok: false, error: "Message cannot be empty." });
      return;
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const thread = supportThreadsStore.get(caller.threadId) || {
      threadId: caller.threadId,
      displayName: caller.displayName,
      phoneNumber: caller.phoneNumber,
      unreadForAdmin: false,
      updatedAtIso: nowIso,
      messages: []
    };
    if (caller.displayName) thread.displayName = caller.displayName;
    if (caller.phoneNumber) thread.phoneNumber = caller.phoneNumber;
    const userMsg = {
      id: `msg_${Date.now()}_${crypto7.randomBytes(3).toString("hex")}`,
      sender: "user",
      channel,
      text,
      createdAtIso: nowIso
    };
    thread.messages = [...thread.messages, userMsg].slice(-80);
    thread.updatedAtIso = nowIso;
    if (channel === "admin") {
      thread.unreadForAdmin = true;
      supportThreadsStore.set(caller.threadId, thread);
      persistSupportChatsSync();
      res.json({ ok: true, thread });
      return;
    }
    const { key: apiKey } = await resolveGeminiApiKey();
    if (!getFreeAiStatus(Boolean(apiKey)).anyConfigured) {
      supportThreadsStore.set(caller.threadId, thread);
      persistSupportChatsSync();
      res.status(503).json({
        ok: false,
        error: "AI assistant is currently unavailable. Add a free AI provider in Admin AI Providers or switch to Live Admin Support.",
        thread
      });
      return;
    }
    const agent = AI_SUPPORT_AGENTS[channel];
    try {
      const historyLines = thread.messages.filter((m) => m.channel === channel).slice(-8).map((m) => `${m.sender === "user" ? "Player" : agent.name}: ${m.text}`).join("\n");
      const aiRes = await generateFreeAiText({
        geminiApiKey: apiKey,
        prompt: historyLines ? `${historyLines}
Player: ${text}`.slice(-6e3) : `Player: ${text}`,
        systemInstruction: buildSupportSystemInstruction(channel),
        maxTokens: 420
      });
      if (!aiRes.ok) {
        throw new Error(aiRes.error || "AI provider temporarily unavailable");
      }
      const replyText = aiRes.text?.trim() || "How else can I assist you on SwariBet today?";
      const aiMsg = {
        id: `msg_${Date.now()}_${crypto7.randomBytes(3).toString("hex")}`,
        sender: "ai",
        channel,
        agentName: agent.name,
        text: replyText,
        createdAtIso: (/* @__PURE__ */ new Date()).toISOString()
      };
      thread.messages = [...thread.messages, aiMsg].slice(-80);
      thread.updatedAtIso = aiMsg.createdAtIso;
      supportThreadsStore.set(caller.threadId, thread);
      persistSupportChatsSync();
      res.json({ ok: true, thread });
    } catch (err) {
      supportThreadsStore.set(caller.threadId, thread);
      persistSupportChatsSync();
      res.status(502).json({
        ok: false,
        error: `AI assistant error: ${formatGeminiApiError(err)}`,
        thread
      });
    }
  });
  app.get("/api/admin/support/threads", requireFirebaseAuth, requireAdminAuth, (_req, res) => {
    const threads = Array.from(supportThreadsStore.values()).filter((t) => t.messages.some((m) => m.channel === "admin")).sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
    res.json({ ok: true, threads });
  });
  app.post("/api/admin/support/reply", requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const threadId = String(req.body?.threadId || "").trim();
    const text = String(req.body?.text || "").trim().slice(0, 1500);
    if (!threadId || !text) {
      res.status(400).json({ ok: false, error: "Thread ID and reply text are required." });
      return;
    }
    const thread = supportThreadsStore.get(threadId);
    if (!thread) {
      res.status(404).json({ ok: false, error: "Support conversation not found." });
      return;
    }
    const replyMsg = {
      id: `msg_${Date.now()}_${crypto7.randomBytes(3).toString("hex")}`,
      sender: "admin",
      channel: "admin",
      agentName: "Support Desk",
      text,
      createdAtIso: (/* @__PURE__ */ new Date()).toISOString()
    };
    thread.messages = [...thread.messages, replyMsg].slice(-80);
    thread.unreadForAdmin = false;
    thread.updatedAtIso = replyMsg.createdAtIso;
    supportThreadsStore.set(threadId, thread);
    persistSupportChatsSync();
    res.json({ ok: true, thread });
  });
  function safeHexCompare(a, b) {
    const cleanA = a.replace(/^sha256=/i, "").trim().toLowerCase();
    const cleanB = b.replace(/^sha256=/i, "").trim().toLowerCase();
    if (!cleanA || cleanA.length !== cleanB.length) return false;
    try {
      return crypto7.timingSafeEqual(Buffer.from(cleanA, "utf8"), Buffer.from(cleanB, "utf8"));
    } catch {
      return false;
    }
  }
  function formatDarajaTimestamp(d = /* @__PURE__ */ new Date()) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  }
  function buildEffectiveIntegrationStatus() {
    const payCfg = getPaymentConfig();
    const sprtCfg = getSportsConfig();
    return {
      paymentConfigured: payCfg.depositConfigured,
      withdrawConfigured: payCfg.withdrawConfigured,
      webhookConfigured: payCfg.webhookConfigured,
      paymentBaseUrl: payCfg.baseUrl,
      activeGateways: payCfg.activeGateways,
      sportsKeyConfigured: Boolean(sprtCfg.apiKey),
      sportsBaseUrl: sprtCfg.baseUrl,
      envSportsFallback: Boolean((process.env.SPORTSCORE_API_KEY || "").trim())
    };
  }
  app.get("/api/admin/firebase/status", requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const health = await checkAdminDatabaseAccess();
      res.json({
        ok: true,
        authProjectId: AUTH_FIREBASE_CONFIG.projectId,
        authDatabaseId: AUTH_FIREBASE_CONFIG.firestoreDatabaseId,
        ...health
      });
    } catch (err) {
      res.json({
        ok: true,
        authProjectId: AUTH_FIREBASE_CONFIG.projectId,
        authDatabaseId: AUTH_FIREBASE_CONFIG.firestoreDatabaseId,
        projectId: AUTH_FIREBASE_CONFIG.projectId,
        primary: {
          projectId: AUTH_FIREBASE_CONFIG.projectId,
          databaseId: AUTH_FIREBASE_CONFIG.firestoreDatabaseId,
          configured: true,
          status: "error",
          message: err instanceof Error ? err.message.slice(0, 120) : "Check failed"
        },
        secondary: {
          projectId: FIREBASE_PROJECT_ID,
          databaseId: FIREBASE_DATABASE_ID,
          configured: true,
          status: "error",
          message: "Check failed"
        }
      });
    }
  });
  app.get("/api/admin/firebase/diagnose", requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const report = await diagnoseFirestoreConnections();
      res.json({
        ok: true,
        ...report
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 240) : "Diagnostic probe failed."
      });
    }
  });
  app.post("/api/admin/firebase/sync", requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const effectiveStatus = buildEffectiveIntegrationStatus();
      const [siteRes, intRes, health] = await Promise.all([
        mirrorAdminDocSet("siteConfig", "public", siteConfig),
        mirrorAdminDocSet(
          "adminIntegrations",
          "config",
          adminIntegrationsStore
        ),
        checkAdminDatabaseAccess(),
        mirrorAdminDocSet("paymentConfig", "public", {
          primaryProvider: adminIntegrationsStore.payment.primaryProvider,
          paymentConfigured: Boolean(effectiveStatus.paymentConfigured),
          withdrawConfigured: Boolean(effectiveStatus.withdrawConfigured),
          webhookConfigured: Boolean(effectiveStatus.webhookConfigured),
          sportsKeyConfigured: Boolean(effectiveStatus.sportsKeyConfigured),
          activeGateways: Array.isArray(effectiveStatus.activeGateways) ? effectiveStatus.activeGateways.slice(0, 16) : [],
          updatedAtIso: adminIntegrationsStore.updatedAtIso
        }).catch(() => ({ mirroredCount: 0 }))
      ]);
      res.json({
        ok: true,
        siteConfigMirrored: siteRes.mirroredCount,
        integrationsMirrored: intRes.mirroredCount,
        authProjectId: AUTH_FIREBASE_CONFIG.projectId,
        authDatabaseId: AUTH_FIREBASE_CONFIG.firestoreDatabaseId,
        ...health
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 140) : "Database sync failed."
      });
    }
  });
  app.get("/api/admin/firebase/service-account", requireFirebaseAuth, requireAdminAuth, (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({
      ok: true,
      serviceAccount: getServiceAccountStatus(),
      secondaryServiceAccount: getSecondaryServiceAccountStatus()
    });
  });
  app.post("/api/admin/firebase/service-account", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const target = req.body?.target === "secondary" ? "secondary" : "primary";
      const rawJson = req.body?.serviceAccountJson;
      const saved = await saveServiceAccountJson(rawJson, target);
      if (!saved.ok) {
        res.status(400).json({ ok: false, error: saved.error });
        return;
      }
      const health = await checkAdminDatabaseAccess();
      res.json({
        ok: true,
        ...health,
        target,
        serviceAccount: getServiceAccountStatus(),
        secondaryServiceAccount: getSecondaryServiceAccountStatus()
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 140) : "Failed to store service-account JSON."
      });
    }
  });
  app.delete("/api/admin/firebase/service-account", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const target = req.query.target === "secondary" || req.body?.target === "secondary" ? "secondary" : "primary";
      await deleteServiceAccountJson(target);
      const health = await checkAdminDatabaseAccess();
      res.json({
        ok: true,
        ...health,
        target,
        serviceAccount: getServiceAccountStatus(),
        secondaryServiceAccount: getSecondaryServiceAccountStatus()
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 140) : "Failed to remove service-account JSON."
      });
    }
  });
  app.get("/api/admin/firebase/env", requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const pushCfg = await getPushConfig();
    const env = getStoredFirebaseEnvStatus();
    res.json({
      ok: true,
      env: {
        ...env,
        FIREBASE_VAPID_KEY: env.FIREBASE_VAPID_KEY || pushCfg.vapidPublicKey || "",
        VITE_FIREBASE_VAPID_KEY: env.VITE_FIREBASE_VAPID_KEY || pushCfg.vapidPublicKey || ""
      },
      serviceAccount: getServiceAccountStatus(),
      secondaryServiceAccount: getSecondaryServiceAccountStatus()
    });
  });
  app.post("/api/admin/firebase/env", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const body = req.body || {};
      const strOrUndef = (k) => typeof body[k] === "string" ? body[k] : void 0;
      const saPrimaryRaw = strOrUndef("FIREBASE_SERVICE_ACCOUNT_JSON")?.trim();
      if (saPrimaryRaw) {
        const saRes = await saveServiceAccountJson(saPrimaryRaw, "primary");
        if (!saRes.ok) {
          res.status(400).json({ ok: false, error: `FIREBASE_SERVICE_ACCOUNT_JSON: ${saRes.error}` });
          return;
        }
      }
      const saSecondaryRaw = strOrUndef("FIREBASE_SECONDARY_SERVICE_ACCOUNT_JSON")?.trim();
      if (saSecondaryRaw) {
        const saRes = await saveServiceAccountJson(saSecondaryRaw, "secondary");
        if (!saRes.ok) {
          res.status(400).json({
            ok: false,
            error: `FIREBASE_SECONDARY_SERVICE_ACCOUNT_JSON: ${saRes.error}`
          });
          return;
        }
      }
      const incomingViteVapid = strOrUndef("VITE_FIREBASE_VAPID_KEY");
      const incomingVapid = strOrUndef("FIREBASE_VAPID_KEY");
      const preferredVapid = incomingVapid && incomingVapid.trim() ? incomingVapid : incomingViteVapid && incomingViteVapid.trim() ? incomingViteVapid : void 0;
      if (preferredVapid !== void 0) {
        const pushSaved = await savePushConfig({ vapidPublicKey: preferredVapid });
        if (!pushSaved.ok) {
          res.status(400).json({ ok: false, error: `VAPID key error: ${pushSaved.error}` });
          return;
        }
        process.env.FIREBASE_VAPID_KEY = pushSaved.settings.vapidPublicKey;
        process.env.VITE_FIREBASE_VAPID_KEY = pushSaved.settings.vapidPublicKey;
      }
      const savedEnv = await saveFirebaseEnvSettings({
        FIREBASE_PROJECT_ID: strOrUndef("FIREBASE_PROJECT_ID"),
        FIREBASE_DATABASE_ID: strOrUndef("FIREBASE_DATABASE_ID"),
        FIREBASE_SECONDARY_PROJECT_ID: strOrUndef("FIREBASE_SECONDARY_PROJECT_ID"),
        FIREBASE_SECONDARY_DATABASE_ID: strOrUndef("FIREBASE_SECONDARY_DATABASE_ID"),
        FIREBASE_VAPID_KEY: preferredVapid !== void 0 ? process.env.FIREBASE_VAPID_KEY : void 0,
        VITE_FIREBASE_VAPID_KEY: preferredVapid !== void 0 ? process.env.VITE_FIREBASE_VAPID_KEY : void 0
      });
      if (!savedEnv.ok) {
        res.status(400).json({ ok: false, error: savedEnv.error });
        return;
      }
      const health = await checkAdminDatabaseAccess();
      res.json({
        ok: true,
        env: savedEnv.env,
        ...health,
        serviceAccount: getServiceAccountStatus(),
        secondaryServiceAccount: getSecondaryServiceAccountStatus()
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 140) : "Failed to save Firebase settings."
      });
    }
  });
  app.get("/api/admin/payments", requireFirebaseAuth, requireAdminAuth, (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const q = String(req.query.q || "").trim().toLowerCase();
    const statusFilter = String(req.query.status || "all").trim().toLowerCase();
    const unique = /* @__PURE__ */ new Map();
    for (const entry of paymentLedger.values()) {
      if (entry?.reference && !unique.has(entry.reference)) {
        unique.set(entry.reference, entry);
      }
    }
    const allEntries = Array.from(unique.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    let pending = 0;
    let completed = 0;
    let failed = 0;
    let completedVolume = 0;
    for (const e of allEntries) {
      if (e.status === "pending") pending += 1;
      else if (e.status === "completed") {
        completed += 1;
        if (e.type === "deposit") completedVolume += Number(e.amount || 0);
      } else if (e.status === "failed") failed += 1;
    }
    const filtered = allEntries.filter((e) => statusFilter === "all" ? true : e.status === statusFilter).filter((e) => {
      if (!q) return true;
      return e.reference.toLowerCase().includes(q) || (e.receiptNumber || "").toLowerCase().includes(q) || (e.providerRef || "").toLowerCase().includes(q) || (e.phone || "").toLowerCase().includes(q) || (e.uid || "").toLowerCase().includes(q);
    }).slice(0, 120);
    res.json({
      ok: true,
      summary: {
        total: allEntries.length,
        pending,
        completed,
        failed,
        completedVolume: Number(completedVolume.toFixed(2))
      },
      payments: filtered
    });
  });
  app.get("/api/admin/payments/callbacks", requireFirebaseAuth, requireAdminAuth, (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true, logs: paymentCallbackLogs.slice(0, 100) });
  });
  app.post("/api/admin/payments/:reference/verify", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const authUser = req.authUser;
    const ref = String(req.params.reference || "").trim();
    const entry = paymentLedger.get(ref);
    if (!entry) {
      res.status(404).json({ ok: false, error: "Transaction reference not found." });
      return;
    }
    if (entry.status !== "pending") {
      res.json({
        ok: true,
        status: entry.status,
        receiptNumber: entry.receiptNumber,
        resultDesc: entry.resultDesc || `Already marked ${entry.status}.`,
        walletCreditStatus: entry.walletCreditStatus || (entry.status === "completed" ? "credited" : "pending"),
        walletCreditError: entry.walletCreditError,
        verificationChecks: entry.verificationChecks,
        alreadyFinalized: true
      });
      return;
    }
    const cfg = getGatewayRuntimeConfig(entry.provider);
    if (entry.provider === "sasapay") {
      if (!cfg.apiKey || !cfg.secretKey) {
        res.status(400).json({ ok: false, error: "SasaPay Client ID / Secret are not configured." });
        return;
      }
      try {
        const outcome = await verifyAndFinalizeSasaPayDeposit(entry, cfg, `admin:${authUser.email || authUser.uid}`);
        recordFinancialAudit({
          event: outcome.verification.action === "credit" ? "deposit_completed" : outcome.verification.action === "fail" ? "deposit_failed" : "deposit_initiated",
          reference: entry.reference,
          uid: entry.uid,
          actorEmail: authUser.email,
          channel: entry.channel,
          networkCode: entry.networkCode,
          amount: entry.amount,
          currency: entry.currency || "KES",
          status: entry.status,
          note: `Admin manual recheck: ${outcome.reason}`
        });
        res.json({
          ok: true,
          status: entry.status,
          receiptNumber: entry.receiptNumber,
          resultDesc: entry.resultDesc,
          verificationError: entry.verificationError,
          verificationChecks: outcome.verification.checks,
          walletCreditStatus: entry.walletCreditStatus,
          walletCreditError: entry.walletCreditError,
          httpStatus: outcome.httpStatus
        });
        return;
      } catch (err) {
        res.status(502).json({
          ok: false,
          error: err instanceof Error ? err.message : "Could not query SasaPay transaction status."
        });
        return;
      }
    }
    res.json({
      ok: true,
      status: entry.status,
      receiptNumber: entry.receiptNumber,
      resultDesc: entry.resultDesc || "Automatic server-side verification supports SasaPay transactions."
    });
  });
  app.get("/api/admin/integrations", requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const hasLocalKeys = Boolean(adminIntegrationsStore.sports.apiKey) || Object.values(adminIntegrationsStore.payment.gateways).some(
      (g) => Boolean(g.apiKey || g.secretKey)
    );
    const remote = await readAdminDoc(
      "adminIntegrations",
      "config"
    ).catch(() => null);
    const remoteNewer = remote?.payment?.gateways && (Date.parse(String(remote.updatedAtIso || "")) || 0) > (Date.parse(String(adminIntegrationsStore.updatedAtIso || "")) || 0);
    if (!hasLocalKeys || remoteNewer) {
      if (remote?.payment?.gateways) {
        const defs = defaultAdminIntegrations();
        adminIntegrationsStore = {
          payment: {
            primaryProvider: remote.payment.primaryProvider || defs.payment.primaryProvider,
            gateways: {
              sasapay: sanitizeGatewayConfig("sasapay", remote.payment.gateways.sasapay || {}, defs.payment.gateways.sasapay),
              astropay: sanitizeGatewayConfig("astropay", remote.payment.gateways.astropay || {}, defs.payment.gateways.astropay),
              paystack: sanitizeGatewayConfig("paystack", remote.payment.gateways.paystack || {}, defs.payment.gateways.paystack),
              daraja: sanitizeGatewayConfig("daraja", remote.payment.gateways.daraja || {}, defs.payment.gateways.daraja),
              custom: sanitizeGatewayConfig("custom", remote.payment.gateways.custom || {}, defs.payment.gateways.custom)
            }
          },
          sports: remote.sports ? {
            provider: remote.sports.provider === "custom" ? "custom" : "sportscore",
            baseUrl: String(remote.sports.baseUrl || defs.sports.baseUrl),
            apiKey: String(remote.sports.apiKey || ""),
            apiKeyHeader: sanitizeHeaderName(remote.sports.apiKeyHeader, "X-Api-Key"),
            liveEndpoint: sanitizeApiPath(remote.sports.liveEndpoint, defs.sports.liveEndpoint),
            fixturesEndpoint: sanitizeApiPath(remote.sports.fixturesEndpoint, defs.sports.fixturesEndpoint)
          } : adminIntegrationsStore.sports,
          updatedAtIso: String(remote.updatedAtIso || (/* @__PURE__ */ new Date()).toISOString())
        };
        persistAdminIntegrationsSync();
        clearSasaPayTokenCache();
      }
    }
    res.json({
      ok: true,
      integrations: adminIntegrationsStore,
      effectiveStatus: buildEffectiveIntegrationStatus()
    });
  });
  app.put("/api/admin/integrations", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const body = req.body || {};
    const rawPayment = body.payment || {};
    const rawSports = body.sports || {};
    const defs = defaultAdminIntegrations();
    const rawSportsBaseUrl = String(rawSports.baseUrl || "").trim();
    const baseSportsCheck = rawSportsBaseUrl ? validateUserProvidedApiBaseUrl(rawSportsBaseUrl) : { ok: true, url: defs.sports.baseUrl };
    if (!baseSportsCheck.ok) {
      res.status(400).json({ ok: false, error: `Sports API: ${baseSportsCheck.error}` });
      return;
    }
    const nextGateways = {
      sasapay: adminIntegrationsStore.payment.gateways.sasapay,
      astropay: adminIntegrationsStore.payment.gateways.astropay,
      paystack: adminIntegrationsStore.payment.gateways.paystack,
      daraja: adminIntegrationsStore.payment.gateways.daraja,
      custom: adminIntegrationsStore.payment.gateways.custom
    };
    const incomingGateways = rawPayment.gateways || {};
    for (const pid of ["sasapay", "astropay", "paystack", "daraja", "custom"]) {
      const incoming = incomingGateways[pid];
      if (!incoming) continue;
      if (incoming.baseUrl !== void 0) {
        const check = validateUserProvidedApiBaseUrl(String(incoming.baseUrl || ""));
        if (!check.ok) {
          res.status(400).json({ ok: false, error: `${pid.toUpperCase()} Base URL: ${check.error}` });
          return;
        }
      }
      if (incoming.callbackUrl !== void 0 && String(incoming.callbackUrl || "").trim()) {
        const cbCheck = validateUserProvidedApiBaseUrl(String(incoming.callbackUrl || ""));
        if (!cbCheck.ok) {
          res.status(400).json({ ok: false, error: `${pid.toUpperCase()} Callback URL: ${cbCheck.error}` });
          return;
        }
      }
      if (incoming.ipnUrl !== void 0 && String(incoming.ipnUrl || "").trim()) {
        const ipnCheck = validateUserProvidedApiBaseUrl(String(incoming.ipnUrl || ""));
        if (!ipnCheck.ok) {
          res.status(400).json({ ok: false, error: `${pid.toUpperCase()} IPN URL: ${ipnCheck.error}` });
          return;
        }
      }
      nextGateways[pid] = sanitizeGatewayConfig(pid, incoming, nextGateways[pid]);
    }
    const reqPrimary = String(rawPayment.primaryProvider || adminIntegrationsStore.payment.primaryProvider || "sasapay").toLowerCase();
    const primaryProvider = reqPrimary === "astropay" || reqPrimary === "paystack" || reqPrimary === "daraja" || reqPrimary === "custom" ? reqPrimary : "sasapay";
    const nextSports = rawSports && Object.keys(rawSports).length > 0 ? {
      provider: rawSports.provider === "custom" ? "custom" : "sportscore",
      baseUrl: baseSportsCheck.url || defs.sports.baseUrl,
      apiKey: rawSports.apiKey !== void 0 ? String(rawSports.apiKey || "").trim().slice(0, 500) : adminIntegrationsStore.sports.apiKey,
      apiKeyHeader: sanitizeHeaderName(rawSports.apiKeyHeader, "X-Api-Key"),
      liveEndpoint: sanitizeApiPath(rawSports.liveEndpoint, "/api/v1/{sport}/live"),
      fixturesEndpoint: sanitizeApiPath(
        rawSports.fixturesEndpoint,
        "/api/v1/fixtures?sport={sport}&date={date}"
      )
    } : adminIntegrationsStore.sports;
    adminIntegrationsStore = {
      payment: {
        primaryProvider,
        gateways: nextGateways
      },
      sports: nextSports,
      updatedAtIso: (/* @__PURE__ */ new Date()).toISOString()
    };
    const effectiveStatus = buildEffectiveIntegrationStatus();
    const [mirrorRes] = await Promise.all([
      mirrorAdminDocSet(
        "adminIntegrations",
        "config",
        adminIntegrationsStore
      ).catch(() => ({ mirroredCount: 0 })),
      mirrorAdminDocSet("paymentConfig", "public", {
        primaryProvider: adminIntegrationsStore.payment.primaryProvider,
        paymentConfigured: Boolean(effectiveStatus.paymentConfigured),
        withdrawConfigured: Boolean(effectiveStatus.withdrawConfigured),
        webhookConfigured: Boolean(effectiveStatus.webhookConfigured),
        sportsKeyConfigured: Boolean(effectiveStatus.sportsKeyConfigured),
        activeGateways: Array.isArray(effectiveStatus.activeGateways) ? effectiveStatus.activeGateways.slice(0, 16) : [],
        updatedAtIso: adminIntegrationsStore.updatedAtIso
      }).catch(() => ({ mirroredCount: 0 }))
    ]);
    try {
      if (!fs8.existsSync(DATA_DIR2)) fs8.mkdirSync(DATA_DIR2, { recursive: true });
      fs8.writeFileSync(
        API_INTEGRATIONS_FILE,
        JSON.stringify(adminIntegrationsStore, null, 2),
        { mode: 384 }
      );
    } catch {
    }
    clearSasaPayTokenCache();
    for (const k of Array.from(cache.keys())) {
      if (k.startsWith("sportscore_") || k.startsWith("jackpot_pools_")) {
        cache.delete(k);
      }
    }
    lastFinishedSyncAt = 0;
    broadcastRealtimeEvent("paymentConfig", { updatedAtIso: adminIntegrationsStore.updatedAtIso });
    res.json({
      ok: true,
      firebaseSaved: mirrorRes.mirroredCount > 0,
      mirroredCount: mirrorRes.mirroredCount,
      integrations: adminIntegrationsStore,
      effectiveStatus
    });
  });
  app.post("/api/admin/integrations/test-sports", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const raw = req.body || {};
    const current = getSportsConfig();
    const baseCheck = validateUserProvidedApiBaseUrl(String(raw.baseUrl || current.baseUrl));
    if (!baseCheck.ok) {
      res.status(400).json({ ok: false, error: baseCheck.error });
      return;
    }
    const baseUrl = baseCheck.url || current.baseUrl;
    const apiKey = typeof raw.apiKey === "string" && raw.apiKey.trim() ? raw.apiKey.trim().slice(0, 500) : current.apiKey;
    const apiKeyHeader = sanitizeHeaderName(raw.apiKeyHeader, current.apiKeyHeader);
    const fixturesEndpoint = sanitizeApiPath(raw.fixturesEndpoint, current.fixturesEndpoint);
    const targetPath = resolveSportsEndpointPath(fixturesEndpoint, "football", getNairobiDateISO(0));
    try {
      const headers = { Accept: "application/json" };
      if (apiKey) {
        if (apiKeyHeader.toLowerCase() === "authorization" && !apiKey.toLowerCase().startsWith("bearer ")) {
          headers[apiKeyHeader] = `Bearer ${apiKey}`;
        } else {
          headers[apiKeyHeader] = apiKey;
        }
      }
      const response = await fetch(`${baseUrl}${targetPath}`, {
        headers,
        signal: AbortSignal.timeout(9e3)
      });
      if (!response.ok) {
        res.status(502).json({
          ok: false,
          error: `Sports API returned HTTP ${response.status} from ${baseUrl}.`
        });
        return;
      }
      const json = await response.json();
      const count = Array.isArray(json) ? json.length : Array.isArray(json?.matches) ? json.matches.length : Array.isArray(json?.response) ? json.response.length : Array.isArray(json?.data) ? json.data.length : 0;
      res.json({
        ok: true,
        message: `Connected to ${baseUrl} \xB7 ${count} football fixture(s) returned today.`,
        count
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? `Connection failed: ${err.message}` : "Sports API test failed."
      });
    }
  });
  let cachedOutboundIp = null;
  const OUTBOUND_IP_TTL_MS = 5 * 60 * 1e3;
  const isValidPublicIpLiteral = (value) => {
    const clean = value.trim();
    if (!clean || clean.length > 64) return false;
    const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(clean);
    if (ipv4Match) {
      return ipv4Match.slice(1).every((part) => {
        const n = Number(part);
        return Number.isInteger(n) && n >= 0 && n <= 255;
      });
    }
    if (clean.includes(":") && /^[0-9a-fA-F:]+$/.test(clean)) {
      return true;
    }
    return false;
  };
  async function detectServerOutboundIp(forceRefresh = false) {
    if (!forceRefresh && cachedOutboundIp && Date.now() - cachedOutboundIp.checkedAt < OUTBOUND_IP_TTL_MS) {
      return {
        ip: cachedOutboundIp.ip,
        source: cachedOutboundIp.source,
        checkedAtIso: new Date(cachedOutboundIp.checkedAt).toISOString()
      };
    }
    const probes = [
      {
        name: "ipify",
        url: "https://api.ipify.org?format=json",
        parse: (t) => String(JSON.parse(t)?.ip || "").trim()
      },
      {
        name: "checkip",
        url: "https://checkip.amazonaws.com/",
        parse: (t) => t.trim()
      },
      {
        name: "ifconfig",
        url: "https://ifconfig.me/ip",
        parse: (t) => t.trim()
      }
    ];
    for (const probe of probes) {
      try {
        const r = await fetch(probe.url, {
          headers: { Accept: "application/json, text/plain" },
          signal: AbortSignal.timeout(4e3)
        });
        if (!r.ok) continue;
        const text = await r.text();
        const candidate = probe.parse(text);
        if (isValidPublicIpLiteral(candidate)) {
          cachedOutboundIp = { ip: candidate, checkedAt: Date.now(), source: probe.name };
          return {
            ip: candidate,
            source: probe.name,
            checkedAtIso: new Date(cachedOutboundIp.checkedAt).toISOString()
          };
        }
      } catch {
      }
    }
    return {
      ip: cachedOutboundIp?.ip || "",
      source: cachedOutboundIp?.source || "unavailable",
      checkedAtIso: (/* @__PURE__ */ new Date()).toISOString()
    };
  }
  app.get("/api/admin/integrations/outbound-ip", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const force = req.query.refresh === "1" || req.query.refresh === "true";
    const result = await detectServerOutboundIp(force);
    res.json({
      ok: Boolean(result.ip),
      ip: result.ip,
      source: result.source,
      checkedAtIso: result.checkedAtIso,
      ...result.ip ? {} : { error: "Could not detect outbound server IP right now. Retry in a moment." }
    });
  });
  app.post("/api/admin/integrations/test-payment", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const raw = req.body || {};
    const providerRaw = String(raw.provider || "sasapay").toLowerCase();
    const provider = providerRaw === "astropay" || providerRaw === "paystack" || providerRaw === "daraja" || providerRaw === "custom" ? providerRaw : "sasapay";
    const current = getGatewayRuntimeConfig(provider);
    const merged = sanitizeGatewayConfig(provider, raw, current);
    const baseCheck = validateUserProvidedApiBaseUrl(String(raw.baseUrl || merged.baseUrl));
    if (!baseCheck.ok) {
      res.status(400).json({ ok: false, error: baseCheck.error });
      return;
    }
    const baseUrl = provider === "sasapay" ? merged.baseUrl : baseCheck.url || merged.baseUrl;
    const apiKey = merged.apiKey;
    const secretKey = merged.secretKey;
    const authKey = secretKey || apiKey;
    if (!apiKey && !secretKey) {
      res.status(400).json({
        ok: false,
        error: `Enter ${merged.label} credentials first before testing.`
      });
      return;
    }
    try {
      if (provider === "sasapay") {
        const effectiveCode = merged.merchantCode || merged.paybillCode || merged.tillCode || "";
        if (!apiKey || !secretKey || !effectiveCode) {
          res.status(400).json({
            ok: false,
            error: "Enter SasaPay Client ID, Client Secret, and a Paybill or Till Merchant Code."
          });
          return;
        }
        clearSasaPayTokenCache();
        const primaryAttempt = await requestSasaPayToken(baseUrl, apiKey, secretKey);
        if (primaryAttempt.ok) {
          res.json({
            ok: true,
            message: `SasaPay (${merged.environment}) authenticated cleanly for Merchant ${effectiveCode}. No customer charge was made.`
          });
          return;
        }
        const isStandardHost = baseUrl.includes("sasapay.app");
        if ((primaryAttempt.status === 401 || primaryAttempt.status === 403 || primaryAttempt.status === 400) && isStandardHost) {
          const altEnv = merged.environment === "production" ? "sandbox" : "production";
          const altBase = altEnv === "production" ? "https://api.sasapay.app/api/v1" : "https://sandbox.sasapay.app/api/v1";
          const altAttempt = await requestSasaPayToken(altBase, apiKey, secretKey);
          if (altAttempt.ok) {
            res.json({
              ok: true,
              detectedEnvironment: altEnv,
              detectedBaseUrl: altBase,
              message: `Keys authenticated in ${altEnv.toUpperCase()} mode! Auto-aligned Environment & Base URL to ${altBase} \u2014 click Save All API Settings to store.`
            });
            return;
          }
          const egress = await detectServerOutboundIp();
          const ipHint = egress.ip ? ` Server outbound IP to whitelist: ${egress.ip}.` : " Check your server outbound IP and ensure it is whitelisted in the SasaPay Developer Portal.";
          res.status(502).json({
            ok: false,
            outboundIp: egress.ip || void 0,
            error: `SasaPay rejected Client ID/Secret on both Sandbox and Production (${primaryAttempt.errorMessage}). Re-copy the Client ID and Client Secret directly from your SasaPay Developer Portal.${ipHint}`
          });
          return;
        }
        const fallbackEgress = primaryAttempt.status === 401 || primaryAttempt.status === 403 ? await detectServerOutboundIp() : null;
        res.status(primaryAttempt.status === 503 ? 503 : 502).json({
          ok: false,
          ...fallbackEgress?.ip ? { outboundIp: fallbackEgress.ip } : {},
          error: fallbackEgress?.ip ? `${primaryAttempt.errorMessage} Server outbound IP to whitelist: ${fallbackEgress.ip}.` : primaryAttempt.errorMessage
        });
        return;
      }
      if (provider === "astropay") {
        if (!apiKey || !secretKey) {
          res.status(400).json({
            ok: false,
            error: "Enter AstroPay API Key (Merchant-Gateway-Api-Key) and Secret Key."
          });
          return;
        }
        const astroBase = resolveAstroPayBaseUrl(baseUrl, merged.environment);
        const probe = await checkAstroPayDepositStatus({
          baseUrl: astroBase,
          apiKey,
          secretKey,
          depositExternalId: "SWARI-CONN-PROBE"
        });
        const rawErr = String(probe.error || "").toLowerCase();
        if (probe.ok || rawErr.includes("not found") || rawErr.includes("404")) {
          res.json({
            ok: true,
            message: `AstroPay (${merged.environment}) connected at ${astroBase}. No customer charge was made.`
          });
          return;
        }
        res.status(502).json({
          ok: false,
          error: probe.error || "AstroPay authentication failed. Check API Key, Secret Key, and Environment."
        });
        return;
      }
      if (provider === "paystack") {
        if (!secretKey) {
          res.status(400).json({ ok: false, error: "Enter Paystack Secret Key (sk_test_... or sk_live_...)." });
          return;
        }
        const probeRes = await fetch(`${baseUrl}/balance`, {
          headers: { Authorization: `Bearer ${secretKey}`, Accept: "application/json" },
          signal: AbortSignal.timeout(1e4)
        });
        const probeJson = await probeRes.json().catch(() => ({}));
        if (!probeRes.ok || probeJson.status === false) {
          res.status(502).json({
            ok: false,
            error: probeJson.message || `Paystack authentication failed (HTTP ${probeRes.status}).`
          });
          return;
        }
        res.json({
          ok: true,
          message: `Paystack (${merged.environment}) authenticated cleanly. Ready for Money In & Money Out.`
        });
        return;
      }
      if (provider === "daraja") {
        if (!apiKey || !secretKey || !merged.shortcode || !merged.passkey) {
          res.status(400).json({ ok: false, error: "Enter Daraja Consumer Key, Consumer Secret, Business Shortcode, and Passkey." });
          return;
        }
        const authRes = await fetch(`${baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
          headers: { Authorization: `Basic ${Buffer.from(`${apiKey}:${secretKey}`).toString("base64")}` },
          signal: AbortSignal.timeout(1e4)
        });
        const authJson = await authRes.json().catch(() => ({}));
        if (!authRes.ok || !authJson.access_token) {
          res.status(502).json({ ok: false, error: `Daraja authentication failed (HTTP ${authRes.status}).` });
          return;
        }
        res.json({ ok: true, message: `M-Pesa Daraja (${merged.environment}) authenticated successfully.` });
        return;
      }
      const quotePath = merged.quotePath || "/";
      const response = await fetch(`${baseUrl}${quotePath}`, {
        headers: { Authorization: `Bearer ${authKey}`, "X-Api-Key": apiKey, Accept: "application/json" },
        signal: AbortSignal.timeout(9e3)
      });
      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        res.status(502).json({
          ok: false,
          error: errBody.error || errBody.message || `Gateway responded with HTTP ${response.status}.`
        });
        return;
      }
      res.json({ ok: true, message: `Connected cleanly to ${merged.label} at ${baseUrl}.` });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : "Payment gateway test failed."
      });
    }
  });
  function resolveSasaPayApiV1Base(baseUrl) {
    const clean = baseUrl.trim().replace(/\/+$/, "");
    return clean.endsWith("/api/v1") ? clean : `${clean.replace(/\/api\/v1\/?$/, "")}/api/v1`;
  }
  const sasaPayTokenCache = /* @__PURE__ */ new Map();
  function clearSasaPayTokenCache() {
    sasaPayTokenCache.clear();
  }
  function makeSasaPayCacheKey(v1Base, clientId, clientSecret) {
    const secretDigest = crypto7.createHash("sha256").update(clientSecret).digest("hex").slice(0, 16);
    return `${v1Base}::${clientId}::${secretDigest}`;
  }
  async function requestSasaPayToken(baseUrl, clientId, clientSecret) {
    const cleanId = sanitizeGatewayCredential(clientId);
    const cleanSecret = sanitizeGatewayCredential(clientSecret);
    const v1Base = resolveSasaPayApiV1Base(baseUrl);
    const authUrl = `${v1Base}/auth/token/?grant_type=client_credentials`;
    const basic = Buffer.from(`${cleanId}:${cleanSecret}`).toString("base64");
    try {
      const response = await fetch(authUrl, {
        method: "GET",
        headers: { Authorization: `Basic ${basic}`, Accept: "application/json" },
        signal: AbortSignal.timeout(12e3)
      });
      const data = await response.json().catch(() => ({}));
      const token = data.access_token || data.accessToken || data.token;
      if (response.ok && token) {
        const expSec = Number(data.expires_in);
        const expiresInSec = Number.isFinite(expSec) && expSec > 120 ? expSec : 3300;
        sasaPayTokenCache.set(makeSasaPayCacheKey(v1Base, cleanId, cleanSecret), {
          token,
          expiresAt: Date.now() + Math.max(60, expiresInSec - 60) * 1e3
        });
        return { ok: true, token, expiresInSec };
      }
      const msg = data.detail || data.message || data.errorMessage || `HTTP ${response.status}`;
      if (response.status === 503 || response.status === 502 || response.status === 504) {
        return {
          ok: false,
          status: 503,
          errorMessage: `SasaPay service unavailable (HTTP ${response.status} at ${v1Base}). Verify Production host, outbound HTTPS connectivity, or confirm C2B activation with SasaPay.`
        };
      }
      if (response.status === 401 || response.status === 403) {
        return {
          ok: false,
          status: response.status,
          errorMessage: `SasaPay rejected Client ID/Secret (${msg}). Verify keys match your selected Sandbox/Production mode.`
        };
      }
      return {
        ok: false,
        status: response.status || 502,
        errorMessage: `SasaPay authentication failed (${msg}).`
      };
    } catch (err) {
      return {
        ok: false,
        status: 502,
        errorMessage: err instanceof Error ? `SasaPay network error: ${err.message}` : "SasaPay authentication timed out."
      };
    }
  }
  async function getSasaPayToken(baseUrl, clientId, clientSecret, forceRefresh = false) {
    const cleanId = sanitizeGatewayCredential(clientId);
    const cleanSecret = sanitizeGatewayCredential(clientSecret);
    const v1Base = resolveSasaPayApiV1Base(baseUrl);
    const key = makeSasaPayCacheKey(v1Base, cleanId, cleanSecret);
    if (!forceRefresh) {
      const cached = sasaPayTokenCache.get(key);
      if (cached && cached.expiresAt > Date.now() + 15e3) {
        return cached.token;
      }
    } else {
      sasaPayTokenCache.delete(key);
    }
    const result = await requestSasaPayToken(v1Base, cleanId, cleanSecret);
    if (!result.ok) {
      throw new Error(result.errorMessage);
    }
    return result.token;
  }
  async function fetchSasaPayMerchantBalance(cfg) {
    const cleanId = sanitizeGatewayCredential(cfg.apiKey);
    const cleanSecret = sanitizeGatewayCredential(cfg.secretKey);
    const effectiveMerchantCode = sanitizeGatewayCredential(
      (cfg.defaultMerchantType === "till" ? cfg.tillCode || cfg.paybillCode : cfg.paybillCode || cfg.tillCode) || cfg.merchantCode
    );
    const v1Base = resolveSasaPayApiV1Base(cfg.baseUrl);
    const environment = v1Base.includes("sandbox.sasapay.app") ? "sandbox" : "production";
    const merchantCodeMasked = effectiveMerchantCode ? `${effectiveMerchantCode.slice(0, 2)}\u2022\u2022\u2022${effectiveMerchantCode.slice(-2)}` : "";
    if (!cleanId || !cleanSecret || !effectiveMerchantCode) {
      return {
        ok: false,
        environment,
        status: 400,
        error: "SasaPay Client ID, Client Secret, and Merchant Code are required to check merchant balance."
      };
    }
    const v2Base = v1Base.replace(/\/api\/v1$/, "/api/v2");
    const queryCandidates = [
      `${v1Base}/payments/check-balance/?MerchantCode=${encodeURIComponent(effectiveMerchantCode)}`,
      `${v2Base}/waas/merchant-balances/?merchantCode=${encodeURIComponent(effectiveMerchantCode)}`
    ];
    const callWithToken = async (url, forceRefresh) => {
      const token = await getSasaPayToken(v1Base, cleanId, cleanSecret, forceRefresh);
      return fetch(url, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json"
        },
        signal: AbortSignal.timeout(1e4)
      });
    };
    let lastStatus = 502;
    let lastError = "Could not read SasaPay merchant balance.";
    try {
      for (const url of queryCandidates) {
        let resp = await callWithToken(url, false);
        if (resp.status === 401) {
          resp = await callWithToken(url, true);
        }
        lastStatus = resp.status;
        const json = await resp.json().catch(() => null);
        if (resp.ok && json) {
          const parsed = parseSasaPayBalanceResponse(json);
          if (parsed) {
            return { ok: true, environment, merchantCodeMasked, balance: parsed };
          }
          lastError = String(
            json.detail || json.message || json.ResponseDescription || "Unexpected SasaPay balance response format."
          );
          continue;
        }
        if (json) {
          lastError = String(
            json.detail || json.message || json.ResponseDescription || `SasaPay balance check HTTP ${resp.status}.`
          );
        } else {
          lastError = `SasaPay balance check returned HTTP ${resp.status}.`;
        }
        if (resp.status !== 404 && resp.status !== 405) {
          break;
        }
      }
      return { ok: false, environment, status: lastStatus, error: lastError };
    } catch (err) {
      return {
        ok: false,
        environment,
        status: 502,
        error: err instanceof Error ? err.message : "SasaPay merchant balance check timed out."
      };
    }
  }
  async function getOAuthClientToken(baseUrl, clientId, clientSecret, label) {
    const cleanRoot = baseUrl.replace(/\/api\/v1\/?$/, "");
    const authUrl = `${cleanRoot}/oauth/v1/generate?grant_type=client_credentials`;
    const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    const response = await fetch(authUrl, {
      method: "GET",
      headers: { Authorization: `Basic ${basic}`, Accept: "application/json" },
      signal: AbortSignal.timeout(12e3)
    });
    const data = await response.json().catch(() => ({}));
    const token = data.access_token || data.accessToken || data.token;
    if (!response.ok || !token) {
      throw new Error(data.detail || data.errorMessage || `${label} authentication failed (HTTP ${response.status}).`);
    }
    return token;
  }
  let depositAccountsSyncInFlight = null;
  async function syncDepositAccountsFromFirestore(_force = true) {
    if (depositAccountsSyncInFlight) return depositAccountsSyncInFlight;
    depositAccountsSyncInFlight = (async () => {
      try {
        const docs = await runFirestoreActiveQuery("depositAccounts", 100);
        if (!docs) return;
        const activeDocs = [];
        for (const d of docs) {
          const id = typeof d.id === "string" ? d.id.trim() : "";
          const providerLabel = typeof d.providerLabel === "string" ? d.providerLabel.trim() : "";
          const accountName = typeof d.accountName === "string" ? d.accountName.trim() : "";
          const accountNumber = typeof d.accountNumber === "string" ? d.accountNumber.trim() : "";
          if (!id || !providerLabel || !accountName || !accountNumber) continue;
          const mRaw = String(d.methodType || "mobile_money");
          const methodType = mRaw === "bank" || mRaw === "paybill" || mRaw === "till" || mRaw === "crypto" || mRaw === "other" ? mRaw : "mobile_money";
          activeDocs.push({
            id,
            countryCode: String(d.countryCode || "KE").toUpperCase().slice(0, 8),
            countryName: String(d.countryName || "Kenya").slice(0, 80),
            currency: String(d.currency || "KES").toUpperCase().slice(0, 10),
            methodType,
            providerLabel,
            accountName,
            accountNumber,
            bankOrNetwork: String(d.bankOrNetwork || providerLabel).slice(0, 100),
            instructions: String(d.instructions || "").slice(0, 600),
            minAmount: Math.max(1, Number(d.minAmount) || 50),
            maxAmount: Math.max(50, Number(d.maxAmount) || 25e4),
            active: d.active !== false,
            createdAtIso: String(d.createdAtIso || (/* @__PURE__ */ new Date()).toISOString()),
            updatedAtIso: String(d.updatedAtIso || (/* @__PURE__ */ new Date()).toISOString())
          });
        }
        const byId = /* @__PURE__ */ new Map();
        for (const inactiveLocal of depositAccountsStore.filter((a) => !a.active)) {
          byId.set(inactiveLocal.id, inactiveLocal);
        }
        for (const remoteAcc of activeDocs) {
          byId.set(remoteAcc.id, remoteAcc);
        }
        const merged = Array.from(byId.values()).sort(
          (a, b) => (b.updatedAtIso || "").localeCompare(a.updatedAtIso || "")
        );
        depositAccountsStore = merged.slice(0, 120);
        persistDepositAccountsSync();
      } catch {
      } finally {
        depositAccountsSyncInFlight = null;
      }
    })();
    return depositAccountsSyncInFlight;
  }
  app.get("/api/deposit-accounts", async (req, res) => {
    await syncDepositAccountsFromFirestore(true).catch(() => {
    });
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    const requestedCountry = String(req.query.country || "").trim().toUpperCase();
    const active = depositAccountsStore.filter((acc) => acc.active);
    const sorted = requestedCountry ? [...active].sort((a, b) => {
      const aScore = a.countryCode === requestedCountry ? 0 : a.countryCode === "GLOBAL" ? 1 : 2;
      const bScore = b.countryCode === requestedCountry ? 0 : b.countryCode === "GLOBAL" ? 1 : 2;
      return aScore - bScore;
    }) : active;
    res.json({ ok: true, accounts: sorted });
  });
  app.get("/api/admin/deposit-accounts", requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    await syncDepositAccountsFromFirestore().catch(() => {
    });
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.json({
      ok: true,
      accounts: depositAccountsStore,
      requests: manualDepositsStore
    });
  });
  app.post("/api/admin/deposit-accounts", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const body = req.body || {};
    const countryCode = String(body.countryCode || "KE").trim().toUpperCase().slice(0, 8) || "KE";
    const countryName = String(body.countryName || countryCode).trim().slice(0, 60) || countryCode;
    const currency = String(body.currency || "KES").trim().toUpperCase().slice(0, 8) || "KES";
    const methodRaw = String(body.methodType || "mobile_money").trim().toLowerCase();
    const methodType = methodRaw === "bank" || methodRaw === "paybill" || methodRaw === "till" || methodRaw === "crypto" || methodRaw === "other" ? methodRaw : "mobile_money";
    const providerLabel = String(body.providerLabel || "").trim().slice(0, 80);
    const accountName = String(body.accountName || "").trim().slice(0, 100);
    const accountNumber = String(body.accountNumber || "").trim().slice(0, 120);
    const bankOrNetwork = String(body.bankOrNetwork || "").trim().slice(0, 80);
    const instructions = String(body.instructions || "").trim().slice(0, 400);
    const minAmount = Math.max(1, Math.round(Number(body.minAmount) || 50));
    const maxAmount = Math.max(minAmount, Math.min(5e7, Math.round(Number(body.maxAmount) || 25e4)));
    const active = body.active !== void 0 ? Boolean(body.active) : true;
    if (!providerLabel || !accountName || !accountNumber) {
      res.status(400).json({
        ok: false,
        error: "Provide Provider Label, Account Holder Name, and Account / Till / Wallet Number."
      });
      return;
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const account = {
      id: `depacc_${Date.now().toString(36)}_${crypto7.randomBytes(3).toString("hex")}`,
      countryCode,
      countryName,
      currency,
      methodType,
      providerLabel,
      accountName,
      accountNumber,
      bankOrNetwork: bankOrNetwork || providerLabel,
      instructions,
      minAmount,
      maxAmount,
      active,
      createdAtIso: nowIso,
      updatedAtIso: nowIso
    };
    depositAccountsStore = [account, ...depositAccountsStore].slice(0, 120);
    await mirrorAdminDocSet("depositAccounts", account.id, account).catch(() => {
    });
    persistDepositAccountsSync();
    broadcastRealtimeEvent("depositAccounts", { updatedAtIso: nowIso });
    res.json({ ok: true, account, accounts: depositAccountsStore });
  });
  app.patch("/api/admin/deposit-accounts/:id", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const id = String(req.params.id || "").trim();
    const idx = depositAccountsStore.findIndex((a) => a.id === id);
    if (idx === -1) {
      res.status(404).json({ ok: false, error: "Deposit account not found." });
      return;
    }
    const existing = depositAccountsStore[idx];
    const body = req.body || {};
    const updated = {
      ...existing,
      ...body.active !== void 0 ? { active: Boolean(body.active) } : {},
      ...body.providerLabel !== void 0 ? { providerLabel: String(body.providerLabel).trim().slice(0, 80) } : {},
      ...body.accountName !== void 0 ? { accountName: String(body.accountName).trim().slice(0, 100) } : {},
      ...body.accountNumber !== void 0 ? { accountNumber: String(body.accountNumber).trim().slice(0, 120) } : {},
      ...body.instructions !== void 0 ? { instructions: String(body.instructions).trim().slice(0, 400) } : {},
      ...body.minAmount !== void 0 ? { minAmount: Math.max(1, Math.round(Number(body.minAmount) || existing.minAmount)) } : {},
      ...body.maxAmount !== void 0 ? { maxAmount: Math.max(10, Math.round(Number(body.maxAmount) || existing.maxAmount)) } : {},
      updatedAtIso: (/* @__PURE__ */ new Date()).toISOString()
    };
    depositAccountsStore[idx] = updated;
    await mirrorAdminDocSet("depositAccounts", updated.id, updated).catch(() => {
    });
    persistDepositAccountsSync();
    broadcastRealtimeEvent("depositAccounts", { updatedAtIso: updated.updatedAtIso });
    res.json({ ok: true, account: updated, accounts: depositAccountsStore });
  });
  app.delete("/api/admin/deposit-accounts/:id", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const id = String(req.params.id || "").trim();
    const before = depositAccountsStore.length;
    depositAccountsStore = depositAccountsStore.filter((a) => a.id !== id);
    if (depositAccountsStore.length === before) {
      res.status(404).json({ ok: false, error: "Deposit account not found." });
      return;
    }
    await mirrorAdminDocDelete("depositAccounts", id).catch(() => {
    });
    persistDepositAccountsSync();
    broadcastRealtimeEvent("depositAccounts", { updatedAtIso: (/* @__PURE__ */ new Date()).toISOString() });
    res.json({ ok: true, accounts: depositAccountsStore });
  });
  app.post("/api/deposits/manual", requireFirebaseAuth, async (req, res) => {
    const authUser = req.authUser;
    const body = req.body || {};
    const accountId = String(body.accountId || "").trim();
    const amount = Number(body.amount);
    const referenceCode = String(body.referenceCode || "").trim().slice(0, 80);
    const senderPhoneOrName = String(body.senderPhoneOrName || "").trim().slice(0, 100);
    const rawPhone = String(body.phone || senderPhoneOrName || "").trim();
    let account = depositAccountsStore.find((a) => a.id === accountId && a.active);
    if (!account) {
      await syncDepositAccountsFromFirestore(true).catch(() => {
      });
      account = depositAccountsStore.find((a) => a.id === accountId && a.active);
    }
    if (!account) {
      res.status(404).json({ ok: false, error: "Selected deposit account is no longer active." });
      return;
    }
    if (!Number.isFinite(amount) || amount < account.minAmount || amount > account.maxAmount) {
      res.status(400).json({
        ok: false,
        error: `Amount must be between ${account.currency} ${account.minAmount.toLocaleString()} and ${account.maxAmount.toLocaleString()}.`
      });
      return;
    }
    if (!referenceCode || referenceCode.length < 3) {
      res.status(400).json({
        ok: false,
        error: "Enter the payment transaction code / reference you received after sending funds."
      });
      return;
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const requestRecord = {
      id: `mdep_${Date.now().toString(36)}_${crypto7.randomBytes(3).toString("hex")}`,
      userId: authUser.uid,
      userEmail: authUser.email,
      userPhone: rawPhone.slice(0, 32),
      accountId: account.id,
      accountLabel: `${account.providerLabel} (${account.accountNumber})`,
      countryCode: account.countryCode,
      currency: account.currency,
      amount: Number(amount.toFixed(2)),
      referenceCode,
      senderPhoneOrName: senderPhoneOrName || rawPhone || "Player transfer",
      status: "pending",
      creditedToWallet: false,
      createdAtIso: nowIso,
      updatedAtIso: nowIso
    };
    manualDepositsStore = [requestRecord, ...manualDepositsStore].slice(0, 500);
    await mirrorAdminDocSet("manualDeposits", requestRecord.id, requestRecord).catch(() => {
    });
    persistManualDepositsSync();
    res.json({
      ok: true,
      request: requestRecord,
      message: `Deposit reference ${referenceCode} submitted to ${account.providerLabel}. Admin verification credits your wallet immediately upon approval.`
    });
  });
  app.get("/api/deposits/manual/my", requireFirebaseAuth, (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const authUser = req.authUser;
    const mine = manualDepositsStore.filter((r) => r.userId === authUser.uid).slice(0, 30);
    res.json({ ok: true, requests: mine });
  });
  app.post("/api/deposits/manual/mark-credited", requireFirebaseAuth, async (req, res) => {
    const authUser = req.authUser;
    const id = String(req.body?.id || "").trim();
    const item = manualDepositsStore.find((r) => r.id === id && r.userId === authUser.uid && r.status === "approved");
    if (!item) {
      res.status(404).json({ ok: false, error: "Approved manual deposit not found." });
      return;
    }
    item.creditedToWallet = true;
    item.updatedAtIso = (/* @__PURE__ */ new Date()).toISOString();
    persistManualDepositsSync();
    const mirrorRes = await mirrorAdminDocSet(
      "manualDeposits",
      item.id,
      item
    ).catch(() => ({ mirroredCount: 0 }));
    res.json({ ok: true, request: item, firebaseSaved: mirrorRes.mirroredCount > 0 });
  });
  app.post("/api/admin/manual-deposits/:id/resolve", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const id = String(req.params.id || "").trim();
    const status = req.body?.status === "approved" ? "approved" : req.body?.status === "rejected" ? "rejected" : null;
    if (!status) {
      res.status(400).json({ ok: false, error: "Status must be approved or rejected." });
      return;
    }
    const item = manualDepositsStore.find((r) => r.id === id);
    if (!item) {
      res.status(404).json({ ok: false, error: "Manual deposit request not found." });
      return;
    }
    item.status = status;
    item.adminNote = String(req.body?.adminNote || "").trim().slice(0, 160);
    item.updatedAtIso = (/* @__PURE__ */ new Date()).toISOString();
    persistManualDepositsSync();
    const mirrorRes = await mirrorAdminDocSet(
      "manualDeposits",
      item.id,
      item
    ).catch(() => ({ mirroredCount: 0 }));
    if (status === "approved" && !item.creditedToWallet && item.userId) {
      const existingW = await hydrateServerWalletFromFirestoreIfUninitialized(item.userId);
      const eligibleBonus = !existingW.welcomeBonusClaimed && (existingW.totalDepositedReal || 0) <= 0 && item.amount > 0;
      const welcomeBonus = eligibleBonus ? Math.min(WELCOME_BONUS_MAX_KES, Number(Number(item.amount).toFixed(2))) : 0;
      item.bonusAwarded = welcomeBonus;
      applyServerWalletChange({
        uid: item.userId,
        delta: item.amount,
        kind: "real",
        label: `Approved Manual Deposit (${item.referenceCode})`,
        opId: `mdep_${item.id}`,
        status: "synced",
        isDeposit: true,
        paymentRef: `mdep_${item.id}`
      });
      if (welcomeBonus > 0) {
        applyServerWalletChange({
          uid: item.userId,
          delta: welcomeBonus,
          kind: "real",
          label: `100% First-Time Real Bonus (Play KES ${WELCOME_BONUS_CASINO_WAGER_KES.toLocaleString()} Casino to Withdraw)`,
          opId: `mbon_${item.id}`,
          status: "synced",
          isBonus: true,
          welcomeBonusGrant: {
            amount: welcomeBonus,
            wagerRequired: WELCOME_BONUS_CASINO_WAGER_KES
          },
          paymentRef: `mbon_${item.id}`
        });
      }
      persistManualDepositsSync();
      void mirrorAdminDocSet("manualDeposits", item.id, item).catch(() => {
      });
    }
    res.json({ ok: true, request: item, requests: manualDepositsStore, firebaseSaved: mirrorRes.mirroredCount > 0 });
  });
  function inferSnapCollectionNetwork(phoneDigits, countryCode, explicit) {
    const cleanExp = String(explicit || "").trim().toLowerCase();
    if (cleanExp === "mpesa_ke" || cleanExp === "airtel_ke" || cleanExp === "mtn_ug" || cleanExp === "airtel_ug") {
      return cleanExp;
    }
    if (countryCode === "UG" || phoneDigits.startsWith("256")) {
      if (/^256(70|74|75|20)/.test(phoneDigits)) return "airtel_ug";
      return "mtn_ug";
    }
    if (/^254(73|78|75[0-6]|10)/.test(phoneDigits)) return "airtel_ke";
    return "mpesa_ke";
  }
  app.post("/api/admin/integrations/ai-detect", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const queryText = String(req.body?.query || "").trim().slice(0, 300);
    if (!queryText) {
      res.status(400).json({ ok: false, error: "Enter a payment provider name or official API documentation URL." });
      return;
    }
    const { key: apiKey } = await resolveGeminiApiKey();
    if (!getFreeAiStatus(Boolean(apiKey)).anyConfigured) {
      const q = queryText.toLowerCase();
      const knownSpecs = [
        {
          match: ["sasapay"],
          label: "SasaPay",
          baseUrl: "https://api.sasapay.app/api/v1",
          authType: "OAuth2 Client Credentials",
          depositPath: "/payments/request-payment/",
          withdrawPath: "/payments/b2c/",
          quotePath: "/payments/check-balance/",
          webhookHint: "Verify callback payload & TransactionReference via SasaPay IPN URL.",
          docsUrl: "https://developer.sasapay.app",
          notes: "Supports Kenya M-Pesa/Airtel C2B & B2C; use https://sandbox.sasapay.app/api/v1 for sandbox."
        },
        {
          match: ["paystack"],
          label: "Paystack",
          baseUrl: "https://api.paystack.co",
          authType: "Bearer Secret Key",
          depositPath: "/charge",
          withdrawPath: "/transfer",
          quotePath: "/balance",
          webhookHint: "Verify x-paystack-signature header using HMAC-SHA512 with your secret key.",
          docsUrl: "https://paystack.com/docs/api/",
          notes: "Supports KES, NGN, GHS, ZAR cards and mobile money."
        },
        {
          match: ["daraja", "safaricom", "mpesa", "m-pesa"],
          label: "Safaricom M-Pesa Daraja",
          baseUrl: "https://api.safaricom.co.ke",
          authType: "OAuth2 Basic Auth (Consumer Key/Secret)",
          depositPath: "/mpesa/stkpush/v1/processrequest",
          withdrawPath: "/mpesa/b2c/v3/paymentrequest",
          quotePath: "/mpesa/accountbalance/v1/query",
          webhookHint: "Match CheckoutRequestID & ResultCode from Safaricom callback POST.",
          docsUrl: "https://developer.safaricom.co.ke/APIs",
          notes: "Kenya M-Pesa STK Push & B2C; use https://sandbox.safaricom.co.ke for sandbox."
        },
        {
          match: ["pesapal"],
          label: "Pesapal v3",
          baseUrl: "https://pay.pesapal.com/v3",
          authType: "Bearer Token (Consumer Key/Secret)",
          depositPath: "/api/Transactions/SubmitOrderRequest",
          withdrawPath: "/api/Transactions/SubmitOrderRequest",
          quotePath: "/api/Transactions/GetTransactionStatus",
          webhookHint: "Confirm OrderTrackingId via GetTransactionStatus after IPN callback.",
          docsUrl: "https://developer.pesapal.com",
          notes: "East Africa cards & mobile money; sandbox is https://cybqa.pesapal.com/pesapalv3."
        },
        {
          match: ["flutterwave", "rave"],
          label: "Flutterwave v3",
          baseUrl: "https://api.flutterwave.com/v3",
          authType: "Bearer Secret Key",
          depositPath: "/charges?type=mpesa",
          withdrawPath: "/transfers",
          quotePath: "/balances",
          webhookHint: "Verify verif-hash header matches your configured webhook secret hash.",
          docsUrl: "https://developer.flutterwave.com/docs",
          notes: "Pan-African cards & mobile money (KES, UGX, TZS, NGN, GHS, ZAR)."
        },
        {
          match: ["stripe"],
          label: "Stripe",
          baseUrl: "https://api.stripe.com/v1",
          authType: "Bearer Secret Key",
          depositPath: "/payment_intents",
          withdrawPath: "/payouts",
          quotePath: "/balance",
          webhookHint: "Verify Stripe-Signature header using HMAC-SHA256 webhook signing secret.",
          docsUrl: "https://docs.stripe.com/api",
          notes: "Global card payments & payouts."
        },
        {
          match: ["paypal"],
          label: "PayPal REST",
          baseUrl: "https://api-m.paypal.com",
          authType: "OAuth2 Client Credentials",
          depositPath: "/v2/checkout/orders",
          withdrawPath: "/v1/payments/payouts",
          quotePath: "/v1/reporting/balances",
          webhookHint: "Verify PayPal webhook transmission headers via /v1/notifications/verify-webhook-signature.",
          docsUrl: "https://developer.paypal.com/docs/api/overview/",
          notes: "Global checkout; sandbox is https://api-m.sandbox.paypal.com."
        }
      ];
      const matched = knownSpecs.find((s) => s.match.some((m) => q.includes(m)));
      if (matched) {
        res.json({
          ok: true,
          settings: {
            label: matched.label,
            baseUrl: matched.baseUrl,
            authType: matched.authType,
            depositPath: matched.depositPath,
            withdrawPath: matched.withdrawPath,
            quotePath: matched.quotePath,
            webhookHint: matched.webhookHint,
            docsUrl: matched.docsUrl,
            notes: `${matched.notes} (Built-in official spec; add GEMINI_API_KEY on server for live web lookup of unlisted providers.)`
          },
          sources: [{ title: `${matched.label} Official Docs`, url: matched.docsUrl }]
        });
        return;
      }
      res.status(503).json({
        ok: false,
        error: "Live AI lookup needs GEMINI_API_KEY set in this server environment. For SasaPay, Paystack, Daraja, Pesapal, Flutterwave, Stripe, or PayPal, search the provider name directly."
      });
      return;
    }
    try {
      const prompt = [
        `Research the official REST API documentation for the payment provider or URL: "${queryText}".`,
        "Return ONLY a single valid JSON object (no markdown fences, no extra prose) with these exact keys:",
        "{",
        '  "label": "Official provider display name",',
        '  "baseUrl": "Official production HTTPS API base URL (must start with https://)",',
        '  "authType": "Short auth description e.g. Bearer Secret Key, OAuth2 Client Credentials, Basic Auth",',
        '  "depositPath": "Collection/charge/STK push endpoint path starting with /",',
        '  "withdrawPath": "Payout/disbursement/B2C endpoint path starting with /",',
        '  "quotePath": "Balance/fee/status query path starting with / or empty string",',
        '  "webhookHint": "Signature header and verification method e.g. HMAC-SHA256 header name",',
        '  "docsUrl": "Official developer documentation HTTPS URL",',
        '  "notes": "One concise sentence about supported currencies/regions or setup tip"',
        "}"
      ].join("\n");
      const aiRes = await generateFreeAiText({
        geminiApiKey: apiKey,
        prompt,
        requireJson: true,
        enableGoogleSearch: true,
        maxTokens: 600
      });
      if (!aiRes.ok) {
        res.status(502).json({
          ok: false,
          error: `AI lookup failed: ${aiRes.error || "temporarily unavailable"}`
        });
        return;
      }
      const rawText = String(aiRes.text || "").trim();
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      const parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : {};
      const baseCheck = validateUserProvidedApiBaseUrl(String(parsed.baseUrl || ""));
      const docsCheck = validateUserProvidedApiBaseUrl(String(parsed.docsUrl || ""));
      const sources = aiRes.citations || [];
      res.json({
        ok: true,
        provider: aiRes.provider,
        settings: {
          label: String(parsed.label || queryText).trim().slice(0, 40),
          baseUrl: baseCheck.ok ? baseCheck.url : "",
          authType: String(parsed.authType || "Bearer API Key").trim().slice(0, 80),
          depositPath: sanitizeApiPath(parsed.depositPath, "/charges"),
          withdrawPath: sanitizeApiPath(parsed.withdrawPath, "/disbursements"),
          quotePath: parsed.quotePath ? sanitizeApiPath(parsed.quotePath, "") : "",
          webhookHint: String(parsed.webhookHint || "").trim().slice(0, 220),
          docsUrl: docsCheck.ok ? docsCheck.url : "",
          notes: String(parsed.notes || "").trim().slice(0, 280)
        },
        sources: sources.slice(0, 6)
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: `AI lookup failed: ${formatGeminiApiError(err)}`
      });
    }
  });
  let remotePaymentSyncInFlight = null;
  async function getRemotePaymentPublicConfig() {
    if (remotePaymentSyncInFlight) return remotePaymentSyncInFlight;
    remotePaymentSyncInFlight = fetchFirestorePublicDoc("paymentConfig/public").catch(() => null).finally(() => {
      remotePaymentSyncInFlight = null;
    });
    return remotePaymentSyncInFlight;
  }
  app.get("/api/mpesa/config-status", async (_req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    const [, remotePay] = await Promise.all([
      syncDepositAccountsFromFirestore().catch(() => {
      }),
      getRemotePaymentPublicConfig().catch(() => null)
    ]);
    const cfg = getPaymentConfig();
    const remoteUpdatedMs = remotePay && typeof remotePay.updatedAtIso === "string" ? Date.parse(remotePay.updatedAtIso) : 0;
    const localUpdatedMs = adminIntegrationsStore.updatedAtIso ? Date.parse(adminIntegrationsStore.updatedAtIso) : 0;
    const preferRemote = Boolean(remotePay && (!localUpdatedMs || remoteUpdatedMs > localUpdatedMs));
    const sasaCfgPublic = sasaPayStore.getSettings();
    res.json({
      ok: true,
      provider: "sasapay",
      configured: cfg.depositConfigured,
      withdrawConfigured: cfg.withdrawConfigured,
      webhookConfigured: cfg.webhookConfigured,
      activeGateways: cfg.activeGateways.filter((g) => g.id === "sasapay"),
      sasapayConfig: {
        environment: sasaCfgPublic.environment,
        channels: sasaCfgPublic.channels,
        limits: sasaCfgPublic.limits,
        updatedAtIso: sasaCfgPublic.updatedAtIso
      },
      depositAccountsCount: depositAccountsStore.filter((a) => a.active).length,
      updatedAtIso: (preferRemote && typeof remotePay?.updatedAtIso === "string" ? remotePay.updatedAtIso : adminIntegrationsStore.updatedAtIso) || void 0
    });
  });
  app.get("/api/admin/sasapay/config", requireFirebaseAuth, requireAdminAuth, (_req, res) => {
    const sasaRuntime = getGatewayRuntimeConfig("sasapay");
    const settings = sasaPayStore.getSettings();
    res.json({
      ok: true,
      settings,
      credentials: {
        clientIdConfigured: Boolean(sanitizeGatewayCredential(sasaRuntime.apiKey)),
        clientSecretConfigured: Boolean(sanitizeGatewayCredential(sasaRuntime.secretKey)),
        merchantCodeConfigured: Boolean(
          sanitizeGatewayCredential(sasaRuntime.merchantCode || sasaRuntime.paybillCode || sasaRuntime.tillCode)
        ),
        webhookSecretConfigured: Boolean(sanitizeGatewayCredential(sasaRuntime.webhookSecret)),
        depositEnabled: Boolean(sasaRuntime.depositConfigured),
        withdrawEnabled: Boolean(sasaRuntime.withdrawConfigured),
        callbackUrl: sasaRuntime.callbackUrl
      }
    });
  });
  app.put("/api/admin/sasapay/config", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const authUser = req.authUser;
    const saved = sasaPayStore.updateSettings(req.body || {});
    if (adminIntegrationsStore.payment.gateways.sasapay) {
      adminIntegrationsStore.payment.gateways.sasapay.environment = saved.environment;
      adminIntegrationsStore.payment.gateways.sasapay.baseUrl = saved.environment === "production" ? "https://api.sasapay.app/api/v1" : "https://sandbox.sasapay.app/api/v1";
      adminIntegrationsStore.payment.primaryProvider = "sasapay";
      adminIntegrationsStore.updatedAtIso = saved.updatedAtIso;
      persistAdminIntegrationsSync();
    }
    await mirrorAdminDocSet("sasapayConfig", "public", {
      environment: saved.environment,
      channels: saved.channels,
      limits: saved.limits,
      updatedAtIso: saved.updatedAtIso
    }).catch(() => {
    });
    recordFinancialAudit({
      event: "config_updated",
      reference: `CFG-${Date.now().toString(36).toUpperCase()}`,
      uid: authUser.uid,
      actorEmail: authUser.email,
      status: saved.environment,
      note: `Updated SasaPay merchant settings (${saved.environment}).`
    });
    res.json({ ok: true, settings: saved });
  });
  app.get("/api/admin/sasapay/reconcile", requireFirebaseAuth, requireAdminAuth, (_req, res) => {
    const allEntries = Array.from(
      new Map(Array.from(paymentLedger.values()).map((e) => [e.reference, e])).values()
    ).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    let totalDeposited = 0;
    let totalWithdrawn = 0;
    let totalFees = 0;
    let pendingDeposits = 0;
    let pendingWithdrawals = 0;
    let pendingReviewWithdrawals = 0;
    let failedCount = 0;
    for (const e of allEntries) {
      if (e.type === "deposit") {
        if (e.status === "completed") totalDeposited += Number(e.amount) || 0;
        else if (e.status === "pending") pendingDeposits += Number(e.amount) || 0;
        else if (e.status === "failed") failedCount += 1;
      } else if (e.type === "withdraw") {
        if (e.status === "completed") {
          totalWithdrawn += Number(e.amount) || 0;
          totalFees += Number(e.fee) || 0;
        } else if (e.status === "pending") {
          pendingWithdrawals += Number(e.amount) || 0;
        } else if (e.status === "pending_review") {
          pendingReviewWithdrawals += Number(e.amount) || 0;
        } else if (e.status === "failed") {
          failedCount += 1;
        }
      }
    }
    res.json({
      ok: true,
      summary: {
        totalDeposited: Math.round(totalDeposited * 100) / 100,
        totalWithdrawn: Math.round(totalWithdrawn * 100) / 100,
        totalFees: Math.round(totalFees * 100) / 100,
        pendingDeposits: Math.round(pendingDeposits * 100) / 100,
        pendingWithdrawals: Math.round(pendingWithdrawals * 100) / 100,
        pendingReviewWithdrawals: Math.round(pendingReviewWithdrawals * 100) / 100,
        failedCount,
        totalTransactions: allEntries.length
      },
      pendingReview: allEntries.filter((e) => e.type === "withdraw" && e.status === "pending_review"),
      recentTransactions: allEntries.slice(0, 80),
      auditLogs: sasaPayStore.getAuditLogs(100),
      callbackLogs: paymentCallbackLogs.slice(0, 100)
    });
  });
  app.post("/api/admin/sasapay/test-connection", requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const cfg = getGatewayRuntimeConfig("sasapay");
    const cleanId = sanitizeGatewayCredential(cfg.apiKey);
    const cleanSecret = sanitizeGatewayCredential(cfg.secretKey);
    const v1Base = resolveSasaPayApiV1Base(cfg.baseUrl);
    if (!cleanId || !cleanSecret) {
      res.status(400).json({
        ok: false,
        status: "Configuration Missing",
        environment: v1Base.includes("sandbox.sasapay.app") ? "sandbox" : "production",
        error: "SasaPay Client ID and Client Secret are required."
      });
      return;
    }
    const tok = await requestSasaPayToken(v1Base, cleanId, cleanSecret);
    if (!tok.ok) {
      res.status(502).json({
        ok: false,
        status: tok.status === 401 || tok.status === 403 ? "Authentication Failed" : "Not Connected",
        environment: v1Base.includes("sandbox.sasapay.app") ? "sandbox" : "production",
        baseUrl: v1Base,
        error: tok.errorMessage
      });
      return;
    }
    res.json({
      ok: true,
      status: "Connected",
      environment: v1Base.includes("sandbox.sasapay.app") ? "sandbox" : "production",
      baseUrl: v1Base,
      expiresInSec: tok.expiresInSec,
      message: `Connected to SasaPay ${v1Base.includes("sandbox.sasapay.app") ? "Sandbox" : "Production"} API.`
    });
  });
  app.post("/api/admin/sasapay/check-oauth", requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const cfg = getGatewayRuntimeConfig("sasapay");
    const cleanId = sanitizeGatewayCredential(cfg.apiKey);
    const cleanSecret = sanitizeGatewayCredential(cfg.secretKey);
    const v1Base = resolveSasaPayApiV1Base(cfg.baseUrl);
    if (!cleanId || !cleanSecret) {
      res.status(400).json({ ok: false, status: "Configuration Missing", error: "Missing Client ID or Client Secret." });
      return;
    }
    clearSasaPayTokenCache();
    const tok = await requestSasaPayToken(v1Base, cleanId, cleanSecret);
    if (!tok.ok) {
      res.status(502).json({
        ok: false,
        status: "Authentication Failed",
        httpStatus: tok.status,
        error: tok.errorMessage
      });
      return;
    }
    res.json({
      ok: true,
      status: "Connected",
      expiresInSec: tok.expiresInSec,
      tokenLength: tok.token.length,
      message: `Fresh OAuth token issued (expires in ~${Math.round(tok.expiresInSec / 60)} min).`
    });
  });
  app.post("/api/admin/sasapay/check-merchant", requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const cfg = getGatewayRuntimeConfig("sasapay");
    const sasaSettings = sasaPayStore.getSettings();
    const merchantCode = sanitizeGatewayCredential(cfg.merchantCode || cfg.paybillCode || cfg.tillCode);
    const cleanId = sanitizeGatewayCredential(cfg.apiKey);
    const cleanSecret = sanitizeGatewayCredential(cfg.secretKey);
    const v1Base = resolveSasaPayApiV1Base(cfg.baseUrl);
    const checks = {
      environment: v1Base.includes("sandbox.sasapay.app") ? "sandbox" : "production",
      baseUrl: v1Base,
      gatewayEnabled: Boolean(cfg.enabled),
      depositEnabled: Boolean(cfg.depositConfigured),
      withdrawEnabled: Boolean(cfg.withdrawConfigured),
      clientIdSet: Boolean(cleanId),
      clientSecretSet: Boolean(cleanSecret),
      merchantCodeSet: Boolean(merchantCode),
      merchantCodeMasked: merchantCode ? `${merchantCode.slice(0, 2)}\u2022\u2022\u2022${merchantCode.slice(-2)}` : "",
      dedicatedWebhookSecretSet: Boolean(sanitizeGatewayCredential(cfg.webhookSecret)),
      callbackUrl: resolveGatewayCallbackUrl(cfg.callbackUrl, "/api/sasapay/callback"),
      ipnUrl: `${getPublicAppOrigin()}/api/sasapay/ipn`,
      currency: "KES",
      enabledChannels: Object.entries(sasaSettings.channels).filter(([, enabled]) => Boolean(enabled)).map(([name]) => name)
    };
    const missing = !cleanId || !cleanSecret || !merchantCode;
    res.json({
      ok: !missing,
      status: missing ? "Configuration Missing" : cfg.enabled ? "Connected" : "Not Connected",
      checks,
      message: missing ? "Missing required SasaPay credentials (Client ID, Client Secret, or Merchant Code)." : "Merchant configuration fields are complete."
    });
  });
  app.get("/api/admin/sasapay/balance", requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const cfg = getGatewayRuntimeConfig("sasapay");
    const balRes = await fetchSasaPayMerchantBalance(cfg);
    if (!balRes.ok) {
      res.status(balRes.status >= 400 && balRes.status < 600 ? balRes.status : 502).json({
        ok: false,
        environment: balRes.environment,
        error: balRes.error
      });
      return;
    }
    res.json({
      ok: true,
      environment: balRes.environment,
      merchantCodeMasked: balRes.merchantCodeMasked,
      balance: balRes.balance
    });
  });
  app.post("/api/admin/sasapay/test-callback", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const cfg = getGatewayRuntimeConfig("sasapay");
    const callbackUrl = resolveGatewayCallbackUrl(cfg.callbackUrl, "/api/sasapay/callback", req);
    const ipnUrl = `${getPublicAppOrigin(req)}/api/sasapay/ipn`;
    const probe = async (url) => {
      try {
        const r = await fetch(url, { method: "GET", signal: AbortSignal.timeout(7e3) });
        const json = await r.json().catch(() => null);
        return { url, ok: r.ok, httpStatus: r.status, response: json };
      } catch (err) {
        return {
          url,
          ok: false,
          httpStatus: 0,
          error: err instanceof Error ? err.message : "Network error"
        };
      }
    };
    const [callbackCheck, ipnCheck] = await Promise.all([probe(callbackUrl), probe(ipnUrl)]);
    res.json({
      ok: callbackCheck.ok && ipnCheck.ok,
      status: callbackCheck.ok ? "Callback Received" : "Not Connected",
      callbackCheck,
      ipnCheck,
      note: "Callbacks never credit wallets alone; server always verifies directly via SasaPay status-query API."
    });
  });
  app.get("/api/admin/sasapay/direct-withdrawals", requireFirebaseAuth, requireAdminAuth, (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true, withdrawals: adminDirectWithdrawals.slice(0, 50) });
  });
  app.post("/api/admin/sasapay/direct-withdraw", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const authUser = req.authUser;
    const rawAmount = Number(req.body?.amount);
    const rawPhone = String(req.body?.phone || "").trim();
    const rawChannel = String(req.body?.channel || "mpesa").trim().toLowerCase();
    const channel = rawChannel === "airtel" ? "airtel" : rawChannel === "sasapay_wallet" ? "sasapay_wallet" : "mpesa";
    const reason = String(req.body?.reason || "SwariBet Admin Direct Withdrawal").trim().slice(0, 120);
    if (!Number.isFinite(rawAmount) || rawAmount < 10 || rawAmount > 5e5) {
      res.status(400).json({ ok: false, error: "Enter a withdrawal amount between KES 10 and KES 500,000." });
      return;
    }
    const amountCents = Math.round(rawAmount * 100);
    const amount = Number((amountCents / 100).toFixed(2));
    if (reason.length < 3) {
      res.status(400).json({ ok: false, error: "Enter a short reason for this withdrawal." });
      return;
    }
    const cfg = getGatewayRuntimeConfig("sasapay");
    const cleanClientId = sanitizeGatewayCredential(cfg.apiKey);
    const cleanClientSecret = sanitizeGatewayCredential(cfg.secretKey);
    const effectiveMerchantCode = sanitizeGatewayCredential(
      (cfg.defaultMerchantType === "till" ? cfg.tillCode || cfg.paybillCode : cfg.paybillCode || cfg.tillCode) || cfg.merchantCode
    );
    const v1Base = resolveSasaPayApiV1Base(cfg.baseUrl);
    const environment = v1Base.includes("sandbox.sasapay.app") ? "sandbox" : "production";
    if (!cleanClientId || !cleanClientSecret || !effectiveMerchantCode) {
      res.status(503).json({
        ok: false,
        error: "SasaPay credentials are missing. Save Client ID, Client Secret, and Merchant Code in Admin settings first."
      });
      return;
    }
    const norm = normalizeSasaPayPhone(rawPhone, "KE", channel);
    if (!norm.valid || !norm.isKenyan) {
      res.status(400).json({
        ok: false,
        error: !norm.valid ? norm.error : "Enter a valid Kenyan phone number (07XXXXXXXX or 2547XXXXXXXX)."
      });
      return;
    }
    const networkCode = channel === "airtel" ? "63903" : channel === "sasapay_wallet" ? "0" : "63902";
    const balCheck = await fetchSasaPayMerchantBalance(cfg);
    if (balCheck.ok) {
      const floatEval = evaluateSasaPayPayoutFloat({
        balance: balCheck.balance,
        netPayout: amount
      });
      if (!floatEval.sufficient) {
        res.status(409).json({
          ok: false,
          error: floatEval.reason || `Insufficient SasaPay balance (KES ${balCheck.balance.primaryPayoutBalance.toLocaleString()} available for KES ${amount.toLocaleString()}).`,
          balance: balCheck.balance
        });
        return;
      }
    }
    const idempSeed = String(req.body?.idempotencyKey || "").trim().slice(0, 64);
    const reference = idempSeed ? `ADMWDR${crypto7.createHash("sha256").update(idempSeed).digest("hex").slice(0, 12).toUpperCase()}` : `ADMWDR${Date.now().toString(36).toUpperCase()}${crypto7.randomBytes(2).toString("hex").toUpperCase()}`;
    const existing = adminDirectWithdrawals.find((w) => w.reference === reference);
    if (existing) {
      res.json({
        ok: existing.status !== "failed",
        duplicate: true,
        withdrawal: existing,
        message: `Duplicate request ignored \u2014 existing withdrawal ${existing.reference} (${existing.status}).`
      });
      return;
    }
    const callbackUrl = resolveGatewayCallbackUrl(cfg.callbackUrl, "/api/sasapay/callback", req);
    try {
      const sendB2c = async (forceRefresh) => {
        const token = await getSasaPayToken(v1Base, cleanClientId, cleanClientSecret, forceRefresh);
        return fetch(`${v1Base}${cfg.withdrawPath || "/payments/b2c/"}`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            Accept: "application/json"
          },
          body: JSON.stringify({
            MerchantCode: effectiveMerchantCode,
            MerchantTransactionReference: reference,
            Amount: amount.toFixed(2),
            Currency: "KES",
            ReceiverNumber: norm.normalizedSasaPay,
            Channel: networkCode,
            Reason: reason,
            CallBackURL: callbackUrl
          }),
          signal: AbortSignal.timeout(2e4)
        });
      };
      let resp = await sendB2c(false);
      if (resp.status === 401) {
        resp = await sendB2c(true);
      }
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || data.status === false || data.ResponseCode && data.ResponseCode !== "0") {
        const errMsg = data.detail || data.message || data.ResponseDescription || `SasaPay rejected withdrawal (HTTP ${resp.status}).`;
        const failedRec = {
          reference,
          amount,
          currency: "KES",
          channel,
          networkCode,
          recipientPhone: norm.e164,
          reason,
          status: "failed",
          resultDesc: errMsg,
          environment,
          actorEmail: authUser.email || authUser.uid,
          createdAtIso: (/* @__PURE__ */ new Date()).toISOString()
        };
        adminDirectWithdrawals = [failedRec, ...adminDirectWithdrawals].slice(0, 200);
        persistAdminDirectWithdrawalsSync(failedRec);
        recordFinancialAudit({
          event: "withdraw_rejected",
          reference,
          uid: authUser.uid,
          actorEmail: authUser.email,
          channel,
          networkCode,
          amount,
          currency: "KES",
          status: "failed",
          note: `Admin direct SasaPay withdrawal failed: ${errMsg}`
        });
        res.status(502).json({ ok: false, error: errMsg, withdrawal: failedRec });
        return;
      }
      const rec = {
        reference,
        b2cRequestId: data.B2CRequestID || data.OriginatorConversationID || void 0,
        conversationId: data.ConversationID || void 0,
        amount,
        currency: "KES",
        channel,
        networkCode,
        recipientPhone: norm.e164,
        reason,
        status: "submitted",
        resultDesc: data.detail || data.message || data.ResponseDescription || "SasaPay B2C payout submitted.",
        environment,
        actorEmail: authUser.email || authUser.uid,
        createdAtIso: (/* @__PURE__ */ new Date()).toISOString()
      };
      adminDirectWithdrawals = [rec, ...adminDirectWithdrawals].slice(0, 200);
      persistAdminDirectWithdrawalsSync(rec);
      recordFinancialAudit({
        event: "withdraw_approved",
        reference,
        uid: authUser.uid,
        actorEmail: authUser.email,
        channel,
        networkCode,
        amount,
        currency: "KES",
        status: "submitted",
        note: `Direct admin SasaPay withdrawal of KES ${amount.toLocaleString()} to ${norm.e164} (${reason}).`
      });
      if (smsConfigStore.autoSmsEnabled && smsConfigStore.smsOnAdminWithdraw) {
        const notifyPhone = smsConfigStore.alertPhone || norm.e164;
        void sendConfiguredSms(
          notifyPhone,
          `SwariBet Admin: Direct SasaPay withdrawal of KES ${amount.toLocaleString()} sent to ${norm.e164} (Ref ${reference}).`
        ).catch(() => {
        });
      }
      res.json({
        ok: true,
        withdrawal: rec,
        message: `Direct SasaPay payout of KES ${amount.toLocaleString()} submitted to ${norm.e164} (Ref ${reference}).`
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : "Network error calling SasaPay B2C API."
      });
    }
  });
  app.post(
    "/api/admin/sasapay/withdrawals/:reference/review",
    requireFirebaseAuth,
    requireAdminAuth,
    async (req, res) => {
      const authUser = req.authUser;
      const reference = String(req.params.reference || "").trim();
      const action = req.body?.action === "approve" ? "approve" : req.body?.action === "mark_paid" ? "mark_paid" : req.body?.action === "reject" ? "reject" : "";
      const note = String(req.body?.note || "").trim().slice(0, 200);
      const entry = paymentLedger.get(reference);
      if (!entry || entry.type !== "withdraw") {
        res.status(404).json({ ok: false, error: "Withdrawal reference not found." });
        return;
      }
      if (entry.status !== "pending_review") {
        res.status(409).json({ ok: false, error: `Withdrawal is already ${entry.status}.` });
        return;
      }
      if (!action) {
        res.status(400).json({ ok: false, error: 'Action must be "approve", "mark_paid", or "reject".' });
        return;
      }
      if (action === "mark_paid") {
        const debitAmount = Math.max(0, Number(entry.totalDebit ?? entry.amount) || 0);
        entry.status = "completed";
        entry.resultDesc = note || `Marked paid manually by ${authUser.email || authUser.uid}.`;
        entry.reviewedBy = authUser.email || authUser.uid;
        entry.reviewedAtIso = (/* @__PURE__ */ new Date()).toISOString();
        entry.updatedAt = Date.now();
        finalizePaymentLedgerEntry(entry);
        const updatedWallet = applyServerWalletChange({
          uid: entry.uid,
          delta: -debitAmount,
          kind: "real",
          label: `Withdrawal Paid (${entry.reference})`,
          opId: `srv_wdr_${entry.reference}`,
          status: "synced",
          isWithdrawal: true,
          paymentRef: entry.reference
        });
        try {
          await getPrimaryAdminDb();
          for (const dbEntry of getAdminDbEntries()) {
            await dbEntry.db.collection("users").doc(entry.uid).set(
              {
                balance: updatedWallet.balance,
                realBalance: updatedWallet.realBalance,
                fakeBalance: updatedWallet.fakeBalance,
                updatedAtMs: updatedWallet.updatedAtMs
              },
              { merge: true }
            ).catch(() => {
            });
          }
        } catch {
        }
        recordFinancialAudit({
          event: "withdraw_approved",
          reference: entry.reference,
          uid: entry.uid,
          actorEmail: authUser.email,
          channel: entry.channel,
          networkCode: entry.networkCode,
          amount: entry.amount,
          fee: entry.fee,
          currency: entry.currency || "KES",
          status: "completed",
          note: entry.resultDesc
        });
        res.json({ ok: true, status: entry.status, entry, walletBalance: updatedWallet.balance });
        return;
      }
      if (action === "reject") {
        entry.status = "failed";
        entry.resultDesc = note || "Withdrawal rejected by admin; reserved funds released.";
        entry.reviewedBy = authUser.email || authUser.uid;
        entry.reviewedAtIso = (/* @__PURE__ */ new Date()).toISOString();
        entry.updatedAt = Date.now();
        finalizePaymentLedgerEntry(entry);
        recordFinancialAudit({
          event: "withdraw_rejected",
          reference: entry.reference,
          uid: entry.uid,
          actorEmail: authUser.email,
          channel: entry.channel,
          networkCode: entry.networkCode,
          amount: entry.amount,
          fee: entry.fee,
          currency: entry.currency || "KES",
          status: "failed",
          note: entry.resultDesc
        });
        res.json({ ok: true, status: entry.status, entry });
        return;
      }
      const cfg = getGatewayRuntimeConfig("sasapay");
      const cleanClientId = sanitizeGatewayCredential(cfg.apiKey);
      const cleanClientSecret = sanitizeGatewayCredential(cfg.secretKey);
      const effectiveMerchantCode = sanitizeGatewayCredential(
        (cfg.defaultMerchantType === "till" ? cfg.tillCode || cfg.paybillCode : cfg.paybillCode || cfg.tillCode) || cfg.merchantCode
      );
      if (!cfg.withdrawConfigured || !cleanClientId || !cleanClientSecret || !effectiveMerchantCode) {
        res.status(503).json({
          ok: false,
          error: "SasaPay payout credentials are not configured for approval disbursement."
        });
        return;
      }
      const norm = normalizeSasaPayPhone(entry.phone, entry.countryCode || "KE", entry.channel || "mpesa");
      if (!norm.valid || !norm.isKenyan) {
        res.status(400).json({
          ok: false,
          error: !norm.valid ? norm.error : "Only approved Kenyan SasaPay payout destinations are supported."
        });
        return;
      }
      const networkCode = entry.networkCode || resolveSasaPayNetworkCode(entry.channel, norm.localKe);
      const sasaV1Base = resolveSasaPayApiV1Base(cfg.baseUrl);
      const callback = resolveGatewayCallbackUrl(cfg.callbackUrl, "/api/sasapay/callback", req);
      const netPayout = Math.max(
        0,
        Number((Number(entry.amount) - Number(entry.fee || 0)).toFixed(2))
      );
      if (netPayout < 1) {
        res.status(400).json({ ok: false, error: "Net payout after withdrawal fee must be at least KES 1." });
        return;
      }
      try {
        const sendApprovedB2c = async (forceRefresh) => {
          const token = await getSasaPayToken(sasaV1Base, cleanClientId, cleanClientSecret, forceRefresh);
          return fetch(`${sasaV1Base}${cfg.withdrawPath}`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
              Accept: "application/json"
            },
            body: JSON.stringify({
              MerchantCode: effectiveMerchantCode,
              MerchantTransactionReference: entry.reference,
              Amount: netPayout.toFixed(2),
              Currency: "KES",
              ReceiverNumber: norm.normalizedSasaPay,
              Channel: networkCode,
              Reason: "SWARI SHOP Payout",
              CallBackURL: callback
            }),
            signal: AbortSignal.timeout(15e3)
          });
        };
        let resp = await sendApprovedB2c(false);
        if (resp.status === 401) {
          resp = await sendApprovedB2c(true);
        }
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || data.status === false || data.ResponseCode && data.ResponseCode !== "0") {
          const errMsg = data.detail || data.message || data.ResponseDescription || "SasaPay rejected approved payout.";
          const isFloatErr = isSasaPayMerchantFloatError(errMsg);
          if (isFloatErr) {
            entry.resultDesc = `SasaPay float too low (${errMsg}). Top up SasaPay B2C float or click Mark Paid after sending manually.`;
            entry.updatedAt = Date.now();
            savePaymentLedgerEntry(entry);
            recordFinancialAudit({
              event: "withdraw_manual_review",
              reference: entry.reference,
              uid: entry.uid,
              actorEmail: authUser.email,
              channel: entry.channel,
              networkCode,
              amount: entry.amount,
              fee: entry.fee,
              currency: entry.currency || "KES",
              status: "pending_review",
              note: entry.resultDesc
            });
            res.status(409).json({ ok: false, error: entry.resultDesc });
            return;
          }
          entry.status = "failed";
          entry.resultDesc = errMsg;
          entry.reviewedBy = authUser.email || authUser.uid;
          entry.reviewedAtIso = (/* @__PURE__ */ new Date()).toISOString();
          entry.updatedAt = Date.now();
          finalizePaymentLedgerEntry(entry);
          recordFinancialAudit({
            event: "withdraw_failed_reversed",
            reference: entry.reference,
            uid: entry.uid,
            actorEmail: authUser.email,
            channel: entry.channel,
            networkCode,
            amount: entry.amount,
            fee: entry.fee,
            currency: entry.currency || "KES",
            status: "failed",
            note: entry.resultDesc
          });
          res.status(resp.status >= 400 ? resp.status : 502).json({ ok: false, error: entry.resultDesc });
          return;
        }
        entry.status = "pending";
        entry.reviewedBy = authUser.email || authUser.uid;
        entry.reviewedAtIso = (/* @__PURE__ */ new Date()).toISOString();
        entry.providerRef = String(
          data.B2CRequestID || data.ConversationID || data.OriginatorConversationID || entry.reference
        );
        entry.resultDesc = data.detail || "Approved and submitted to SasaPay; awaiting final confirmation.";
        entry.updatedAt = Date.now();
        savePaymentLedgerEntry(
          entry,
          [data.B2CRequestID, data.ConversationID, data.OriginatorConversationID].filter(Boolean)
        );
        recordFinancialAudit({
          event: "withdraw_approved",
          reference: entry.reference,
          uid: entry.uid,
          actorEmail: authUser.email,
          channel: entry.channel,
          networkCode,
          amount: entry.amount,
          fee: entry.fee,
          currency: entry.currency || "KES",
          status: "pending",
          note: note || `Approved by ${authUser.email || authUser.uid} and submitted to SasaPay.`
        });
        res.json({ ok: true, status: entry.status, entry });
      } catch {
        res.status(502).json({ ok: false, error: "Failed to reach SasaPay for payout approval." });
      }
    }
  );
  function computeStkPromptAmount(depositAmount) {
    const amt = Number(depositAmount.toFixed(2));
    if (amt < 100) {
      return Number((amt + 5).toFixed(2));
    }
    const extra = Math.max(10, Math.round(amt * 0.1));
    return Number((amt + extra).toFixed(2));
  }
  const activePaymentPollers = /* @__PURE__ */ new Set();
  const PENDING_POLL_INTERVAL_MS = 5e3;
  function schedulePendingPaymentPoll(entry) {
    if (entry.type !== "deposit" || entry.status !== "pending") return;
    if (activePaymentPollers.has(entry.reference)) return;
    if (entry.flow !== "sasapay-c2b" && entry.flow !== "sasapay-checkout" && entry.flow !== "daraja-stk") return;
    activePaymentPollers.add(entry.reference);
    const tick = async () => {
      try {
        const current = paymentLedger.get(entry.reference);
        if (!current || current.status !== "pending") {
          activePaymentPollers.delete(entry.reference);
          return;
        }
        const cfg = getGatewayRuntimeConfig(current.provider);
        if ((current.flow === "sasapay-c2b" || current.flow === "sasapay-checkout") && cfg.apiKey && cfg.secretKey) {
          const outcome = await verifyAndFinalizeSasaPayDeposit(current, cfg, "auto-poller");
          if (outcome.finalized) {
            activePaymentPollers.delete(entry.reference);
            return;
          }
        } else if (current.flow === "daraja-stk" && current.providerRef && cfg.apiKey && cfg.secretKey && cfg.shortcode && cfg.passkey) {
          const token = await getOAuthClientToken(cfg.baseUrl, cfg.apiKey, cfg.secretKey, "Daraja");
          const timestamp = formatDarajaTimestamp();
          const password = Buffer.from(`${cfg.shortcode}${cfg.passkey}${timestamp}`).toString("base64");
          const r = await fetch(`${cfg.baseUrl}/mpesa/stkpushquery/v1/query`, {
            method: "POST",
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({
              BusinessShortCode: cfg.shortcode,
              Password: password,
              Timestamp: timestamp,
              CheckoutRequestID: current.providerRef
            }),
            signal: AbortSignal.timeout(8e3)
          });
          if (r.ok) {
            const j = await r.json();
            const code = j.ResultCode !== void 0 && j.ResultCode !== null ? String(j.ResultCode) : "";
            if (code === "0") {
              current.status = "completed";
              current.receiptNumber = current.receiptNumber || current.providerRef;
              current.resultDesc = j.ResultDesc || "M-Pesa STK Push confirmed.";
              current.updatedAt = Date.now();
              finalizePaymentLedgerEntry(current);
              activePaymentPollers.delete(entry.reference);
              return;
            }
            if (code && code !== "4999") {
              current.status = "failed";
              current.resultDesc = j.ResultDesc || "M-Pesa transaction was cancelled or failed.";
              current.updatedAt = Date.now();
              finalizePaymentLedgerEntry(current);
              activePaymentPollers.delete(entry.reference);
              return;
            }
          }
        }
      } catch {
      }
      const latest = paymentLedger.get(entry.reference);
      if (latest && latest.status === "pending") {
        const ageMs = Date.now() - (latest.updatedAt || Date.now());
        const nextDelay = ageMs < 3 * 6e4 ? PENDING_POLL_INTERVAL_MS : ageMs < 15 * 6e4 ? 15e3 : 6e4;
        setTimeout(() => void tick(), nextDelay);
      } else {
        activePaymentPollers.delete(entry.reference);
      }
    };
    setTimeout(() => void tick(), 3e3);
  }
  setTimeout(() => {
    const seen = /* @__PURE__ */ new Set();
    for (const entry of paymentLedger.values()) {
      if (!entry?.reference || seen.has(entry.reference)) continue;
      seen.add(entry.reference);
      const wronglyMarkedPendingFailed = entry.type === "deposit" && entry.status === "failed" && !entry.creditedOnServer && entry.walletCreditStatus !== "credited" && (entry.flow === "sasapay-c2b" || entry.flow === "sasapay-checkout") && /^(pending|processing|awaiting.*)$/i.test(
        String(entry.verificationError || entry.resultDesc || "").trim()
      );
      if (wronglyMarkedPendingFailed) {
        entry.status = "pending";
        entry.verificationError = void 0;
        entry.resultDesc = "Re-verifying live payment status with SasaPay...";
        entry.updatedAt = Date.now();
        persistPaymentLedgerSync();
        schedulePendingPaymentPoll(entry);
      } else if (entry.type === "deposit" && entry.status === "pending") {
        schedulePendingPaymentPoll(entry);
      } else if (entry.type === "deposit" && entry.status === "completed" && entry.appliedToFirestore === false) {
        onPaymentEntryFinalized?.(entry);
      }
    }
  }, 4e3);
  app.post("/api/mpesa/deposit", requireFirebaseAuth, async (req, res) => {
    const authUser = req.authUser;
    const rawPhone = String(req.body?.phone || "");
    const amount = Number(req.body?.amount);
    const requestedCountry = typeof req.body?.countryCode === "string" ? req.body.countryCode.trim().toUpperCase() : "KE";
    const requestedCurrency = typeof req.body?.currency === "string" ? req.body.currency.trim().toUpperCase() : "KES";
    const rawChannel = String(req.body?.channel || req.body?.network || "mpesa").trim().toLowerCase();
    const channel = rawChannel.includes("airtel") ? "airtel" : rawChannel.includes("tkash") || rawChannel.includes("t-kash") ? "tkash" : rawChannel.includes("sasapay") ? "sasapay_wallet" : rawChannel.includes("intl") ? "intl_card" : rawChannel.includes("card") ? "card" : rawChannel.includes("link") || req.body?.checkoutMode === "payment_link" ? "payment_link" : "mpesa";
    const sasaSettings = sasaPayStore.getSettings();
    const channelEnabledMap = {
      mpesa: sasaSettings.channels.mpesaDeposit,
      airtel: sasaSettings.channels.airtelDeposit,
      tkash: sasaSettings.channels.tkashDeposit,
      sasapay_wallet: sasaSettings.channels.sasapayWalletDeposit,
      card: sasaSettings.channels.cardDeposit,
      intl_card: sasaSettings.channels.intlCardDeposit,
      payment_link: sasaSettings.channels.paymentLinkDeposit
    };
    if (!channelEnabledMap[channel]) {
      res.status(400).json({
        ok: false,
        error: `The selected SasaPay deposit channel (${channel}) is not currently enabled for this merchant account.`
      });
      return;
    }
    const { minDeposit, maxDeposit } = sasaSettings.limits;
    if (!Number.isFinite(amount) || amount < minDeposit || amount > maxDeposit) {
      res.status(400).json({
        ok: false,
        error: `Deposit must be between ${requestedCurrency} ${minDeposit.toLocaleString()} and ${requestedCurrency} ${maxDeposit.toLocaleString()}.`
      });
      return;
    }
    const isHostedCheckout = channel === "card" || channel === "intl_card" || channel === "payment_link";
    const normPhone = normalizeSasaPayPhone(rawPhone, requestedCountry, channel);
    if (!isHostedCheckout) {
      if (!normPhone.valid) {
        res.status(400).json({ ok: false, error: normPhone.error });
        return;
      }
      if (!normPhone.isKenyan) {
        res.status(400).json({
          ok: false,
          error: `SasaPay mobile-money deposits only support Kenyan numbers (+254). Foreign mobile-money networks (${requestedCountry}) are not assumed supported. Use SasaPay Hosted Card Checkout if enabled.`
        });
        return;
      }
    }
    const depositQuote = computeDepositFee(amount, sasaSettings.limits);
    const creditedAmount = Number(depositQuote.creditAmount.toFixed(2));
    const depositFee = depositQuote.fee;
    const chargeAmount = Number(depositQuote.chargeAmount.toFixed(2));
    const cfg = getGatewayRuntimeConfig("sasapay");
    prunePaymentLedger();
    if (!cfg.depositConfigured) {
      res.status(503).json({
        ok: false,
        code: "PAYMENT_API_NOT_CONFIGURED",
        error: "Deposits are disabled because SasaPay is not enabled for deposits in Admin Studio."
      });
      return;
    }
    const cleanClientId = sanitizeGatewayCredential(cfg.apiKey);
    const cleanClientSecret = sanitizeGatewayCredential(cfg.secretKey);
    const requestedAccountType = req.body?.accountType === "till" ? "till" : req.body?.accountType === "paybill" ? "paybill" : cfg.defaultMerchantType || "paybill";
    const effectiveMerchantCode = sanitizeGatewayCredential(
      (requestedAccountType === "till" ? cfg.tillCode || cfg.paybillCode : cfg.paybillCode || cfg.tillCode) || cfg.merchantCode
    );
    let activeBaseUrl = resolveSasaPayApiV1Base(cfg.baseUrl);
    let activeEnv = activeBaseUrl.includes("sandbox.sasapay.app") ? "sandbox" : "production";
    const callback = resolveGatewayCallbackUrl(cfg.callbackUrl, "/api/sasapay/callback", req);
    const reference = `SWARI${Date.now().toString(36).toUpperCase()}${crypto7.randomBytes(2).toString("hex").toUpperCase()}`;
    const networkCode = isHostedCheckout ? "" : resolveSasaPayNetworkCode(channel, normPhone.valid ? normPhone.localKe : null);
    const localPhone = normPhone.valid ? normPhone.localKe || normPhone.e164 : rawPhone;
    const internationalPhone = normPhone.valid ? normPhone.normalizedSasaPay : "";
    const initialLedgerEntry = {
      reference,
      merchantTransactionRef: reference,
      uid: authUser.uid,
      provider: "sasapay",
      type: "deposit",
      flow: isHostedCheckout ? "sasapay-checkout" : "sasapay-c2b",
      channel,
      ...networkCode ? { networkCode } : {},
      amount: chargeAmount,
      creditedAmount,
      fee: depositFee,
      phone: localPhone,
      currency: isHostedCheckout && requestedCurrency === "USD" ? "USD" : "KES",
      countryCode: isHostedCheckout ? requestedCountry : "KE",
      merchantCode: effectiveMerchantCode,
      status: "pending",
      walletCreditStatus: "pending",
      resultDesc: "Initiating SasaPay payment request...",
      updatedAt: Date.now()
    };
    savePaymentLedgerEntry(initialLedgerEntry);
    try {
      let initialTokenOk = false;
      const primaryTokAttempt = await requestSasaPayToken(activeBaseUrl, cleanClientId, cleanClientSecret);
      if (primaryTokAttempt.ok) {
        initialTokenOk = true;
      } else if (activeBaseUrl.includes("sasapay.app") && (primaryTokAttempt.status === 401 || primaryTokAttempt.status === 403 || primaryTokAttempt.status === 400)) {
        const altBase = activeEnv === "production" ? "https://sandbox.sasapay.app/api/v1" : "https://api.sasapay.app/api/v1";
        const altTokAttempt = await requestSasaPayToken(altBase, cleanClientId, cleanClientSecret);
        if (altTokAttempt.ok) {
          activeBaseUrl = altBase;
          activeEnv = altBase.includes("sandbox.sasapay.app") ? "sandbox" : "production";
          initialTokenOk = true;
        }
      }
      if (!initialTokenOk) {
        const egress = await detectServerOutboundIp();
        const ipHint = egress.ip ? ` Server outbound IP to whitelist: ${egress.ip}.` : "";
        const errMsg = `SasaPay Authorization Failure (${primaryTokAttempt.ok ? "" : primaryTokAttempt.errorMessage}). Verify Client ID, Client Secret, and Sandbox/Production mode in Admin Studio.${ipHint}`;
        initialLedgerEntry.status = "failed";
        initialLedgerEntry.resultDesc = errMsg;
        initialLedgerEntry.updatedAt = Date.now();
        persistPaymentLedgerSync();
        recordFinancialAudit({
          event: "deposit_failed",
          reference,
          uid: authUser.uid,
          actorEmail: authUser.email,
          channel,
          networkCode: networkCode || void 0,
          amount: creditedAmount,
          currency: requestedCurrency,
          status: "failed",
          note: "SasaPay OAuth token failure during deposit."
        });
        res.status(502).json({ ok: false, error: errMsg });
        return;
      }
      if (isHostedCheckout) {
        const token = await getSasaPayToken(activeBaseUrl, cleanClientId, cleanClientSecret, false);
        const hostedPayload = {
          MerchantCode: effectiveMerchantCode,
          Currency: requestedCurrency === "USD" ? "USD" : "KES",
          Amount: chargeAmount.toFixed(2),
          AccountReference: reference,
          TransactionDesc: "SWARI SHOP",
          CallBackURL: callback,
          SuccessURL: callback,
          FailureURL: callback,
          MpesaEnabled: Boolean(sasaSettings.channels.mpesaDeposit),
          AirtelEnabled: Boolean(sasaSettings.channels.airtelDeposit),
          CardEnabled: Boolean(sasaSettings.channels.cardDeposit || sasaSettings.channels.intlCardDeposit),
          SasaPayWalletEnabled: Boolean(sasaSettings.channels.sasapayWalletDeposit),
          ...normPhone.valid ? { PhoneNumber: normPhone.normalizedSasaPay } : {}
        };
        const resp = await fetch(`${activeBaseUrl}/payments/request-payment-link/`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            Accept: "application/json"
          },
          body: JSON.stringify(hostedPayload),
          signal: AbortSignal.timeout(15e3)
        });
        const data2 = await resp.json().catch(() => ({}));
        const checkoutUrl = data2.PaymentLink || data2.CheckoutURL || data2.checkout_url || data2.payment_url || "";
        const providerRef2 = data2.CheckoutRequestID || data2.TransactionReference || reference;
        if (!resp.ok || data2.status === false || !checkoutUrl) {
          const errMsg = data2.detail || data2.message || data2.ResponseDescription || "SasaPay Hosted Checkout is not confirmed or enabled on this merchant account.";
          initialLedgerEntry.status = "failed";
          initialLedgerEntry.resultDesc = errMsg;
          initialLedgerEntry.updatedAt = Date.now();
          persistPaymentLedgerSync();
          recordFinancialAudit({
            event: "deposit_failed",
            reference,
            uid: authUser.uid,
            actorEmail: authUser.email,
            channel,
            amount: creditedAmount,
            currency: requestedCurrency,
            status: "failed",
            note: errMsg
          });
          res.status(resp.status >= 400 ? resp.status : 502).json({ ok: false, error: errMsg });
          return;
        }
        initialLedgerEntry.providerRef = String(providerRef2);
        initialLedgerEntry.checkoutUrl = checkoutUrl;
        initialLedgerEntry.currency = hostedPayload.Currency;
        initialLedgerEntry.resultDesc = "SasaPay Hosted Checkout link generated; awaiting verified payment.";
        initialLedgerEntry.updatedAt = Date.now();
        savePaymentLedgerEntry(initialLedgerEntry, String(providerRef2), data2.TransactionReference);
        schedulePendingPaymentPoll(initialLedgerEntry);
        recordFinancialAudit({
          event: "deposit_initiated",
          reference,
          uid: authUser.uid,
          actorEmail: authUser.email,
          channel,
          amount: chargeAmount,
          fee: depositFee,
          currency: hostedPayload.Currency,
          status: "pending",
          note: `SasaPay hosted checkout link generated (credit ${creditedAmount}, fee ${depositFee}, charged ${chargeAmount}).`
        });
        res.json({
          ok: true,
          mode: "sasapay-live",
          status: "pending",
          checkoutRequestId: reference,
          authorizationUrl: checkoutUrl,
          creditedAmount,
          chargeAmount,
          fee: depositFee,
          message: "Complete your payment securely on SasaPay Hosted Checkout. Your wallet credits only after server verification."
        });
        return;
      }
      const reqPath = normalizeGatewayPath(cfg.depositPath, "/payments/request-payment/");
      const isAuthFailurePayload = (status, payload) => {
        if (status === 401 || status === 403) return true;
        const combined = `${payload.detail || ""} ${payload.message || ""} ${payload.ResponseDescription || ""}`;
        return /authorization|unauthorized|invalid\s*token|authentication\s*fail|expired\s*token/i.test(combined);
      };
      const sendStkOnHost = async (targetBase, forceRefresh) => {
        const token = await getSasaPayToken(targetBase, cleanClientId, cleanClientSecret, forceRefresh);
        const resp = await fetch(`${targetBase}${reqPath}`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            Accept: "application/json"
          },
          body: JSON.stringify({
            MerchantCode: effectiveMerchantCode,
            NetworkCode: networkCode,
            Currency: "KES",
            Amount: chargeAmount.toFixed(2),
            CallBackURL: callback,
            PhoneNumber: internationalPhone,
            TransactionDesc: "SWARI SHOP",
            AccountReference: reference
          }),
          signal: AbortSignal.timeout(15e3)
        });
        const json = await resp.json().catch(() => ({}));
        return { resp, json };
      };
      let { resp: response, json: data } = await sendStkOnHost(activeBaseUrl, false);
      if (isAuthFailurePayload(response.status, data)) {
        clearSasaPayTokenCache();
        ({ resp: response, json: data } = await sendStkOnHost(activeBaseUrl, true));
      }
      if (isAuthFailurePayload(response.status, data) && activeBaseUrl.includes("sasapay.app")) {
        const altBase = activeEnv === "production" ? "https://sandbox.sasapay.app/api/v1" : "https://api.sasapay.app/api/v1";
        const altAttempt = await requestSasaPayToken(altBase, cleanClientId, cleanClientSecret);
        if (altAttempt.ok) {
          const altResult = await sendStkOnHost(altBase, false);
          if (!isAuthFailurePayload(altResult.resp.status, altResult.json)) {
            response = altResult.resp;
            data = altResult.json;
            activeBaseUrl = altBase;
            activeEnv = altBase.includes("sandbox.sasapay.app") ? "sandbox" : "production";
          }
        }
      }
      const providerRef = data.CheckoutRequestID || data.MerchantRequestID || data.TransactionReference;
      if (!response.ok || data.status === false || data.ResponseCode && data.ResponseCode !== "0" || !providerRef) {
        const rawErr = data.detail || data.message || data.ResponseDescription || `SasaPay could not initiate the ${channel.toUpperCase()} prompt.`;
        let errorOut = rawErr;
        if (isAuthFailurePayload(response.status, data)) {
          const egress = await detectServerOutboundIp();
          const ipHint = egress.ip ? ` Whitelist server IP ${egress.ip} in SasaPay Portal.` : "";
          errorOut = `SasaPay ${rawErr} (mode: ${activeEnv}, MerchantCode: ${effectiveMerchantCode || "missing"}). Confirm Client ID, Client Secret, and Merchant Code match your SasaPay ${activeEnv} account.${ipHint}`;
        }
        initialLedgerEntry.status = "failed";
        initialLedgerEntry.resultDesc = errorOut;
        initialLedgerEntry.updatedAt = Date.now();
        persistPaymentLedgerSync();
        recordFinancialAudit({
          event: "deposit_failed",
          reference,
          uid: authUser.uid,
          actorEmail: authUser.email,
          channel,
          networkCode,
          amount: creditedAmount,
          currency: "KES",
          status: "failed",
          note: errorOut
        });
        res.status(response.status >= 400 ? response.status : 502).json({ ok: false, error: errorOut });
        return;
      }
      initialLedgerEntry.providerRef = String(providerRef);
      initialLedgerEntry.resultDesc = data.detail || data.CustomerMessage || `SasaPay ${channel.toUpperCase()} prompt sent.`;
      initialLedgerEntry.updatedAt = Date.now();
      savePaymentLedgerEntry(initialLedgerEntry, String(providerRef), data.MerchantRequestID, data.TransactionReference);
      schedulePendingPaymentPoll(initialLedgerEntry);
      recordFinancialAudit({
        event: "deposit_initiated",
        reference,
        uid: authUser.uid,
        actorEmail: authUser.email,
        channel,
        networkCode,
        amount: chargeAmount,
        fee: depositFee,
        currency: "KES",
        status: "pending",
        note: `SasaPay C2B initiated to ${internationalPhone} (NetworkCode ${networkCode}; credit KES ${creditedAmount}, fee KES ${depositFee}, charged KES ${chargeAmount}).`
      });
      res.json({
        ok: true,
        mode: "sasapay-live",
        status: "pending",
        checkoutRequestId: reference,
        normalizedPhone: internationalPhone,
        networkCode,
        creditedAmount,
        chargeAmount,
        fee: depositFee,
        message: data.detail || data.CustomerMessage || `SWARI SHOP prompt sent to ${internationalPhone} for KES ${chargeAmount.toLocaleString()}. Enter your PIN to complete.`
      });
      return;
    } catch (err) {
      recordFinancialAudit({
        event: "deposit_failed",
        reference,
        uid: authUser.uid,
        actorEmail: authUser.email,
        channel,
        networkCode: networkCode || void 0,
        amount: creditedAmount,
        currency: requestedCurrency,
        status: "failed",
        note: err instanceof Error ? err.message : "SasaPay deposit request failed."
      });
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : "SasaPay deposit request failed."
      });
    }
  });
  app.get("/api/mpesa/withdraw-quote", requireFirebaseAuth, async (req, res) => {
    const sasaSettings = sasaPayStore.getSettings();
    const { minWithdraw, maxWithdraw, requireManualApprovalAbove } = sasaSettings.limits;
    const amount = Math.round(Number(req.query.amount));
    if (!Number.isFinite(amount) || amount < minWithdraw || amount > maxWithdraw) {
      res.status(400).json({
        ok: false,
        error: `Amount must be between KES ${minWithdraw.toLocaleString()} and KES ${maxWithdraw.toLocaleString()}.`
      });
      return;
    }
    const quote = computeWithdrawalFee(amount, sasaSettings.limits);
    res.json({
      ok: true,
      provider: "sasapay",
      amount,
      fee: quote.fee,
      totalDebit: quote.totalDebit,
      netPayout: quote.netPayout,
      requiresManualApproval: amount >= requireManualApprovalAbove,
      manualApprovalThreshold: requireManualApprovalAbove
    });
  });
  app.post("/api/mpesa/withdraw", requireFirebaseAuth, withdrawRateLimit, async (req, res) => {
    const authUser = req.authUser;
    const rawPhone = String(req.body?.phone || "");
    const amount = Math.round(Number(req.body?.amount));
    const requestedCountry = typeof req.body?.countryCode === "string" ? req.body.countryCode.trim().toUpperCase() : "KE";
    const rawChannel = String(req.body?.channel || req.body?.network || "mpesa").trim().toLowerCase();
    const channel = rawChannel.includes("airtel") ? "airtel" : rawChannel.includes("tkash") || rawChannel.includes("t-kash") ? "tkash" : rawChannel.includes("sasapay") ? "sasapay_wallet" : "mpesa";
    const sasaSettings = sasaPayStore.getSettings();
    const withdrawChannelEnabled = {
      mpesa: sasaSettings.channels.mpesaWithdraw,
      airtel: sasaSettings.channels.airtelWithdraw,
      tkash: sasaSettings.channels.tkashWithdraw,
      sasapay_wallet: sasaSettings.channels.sasapayWalletWithdraw
    };
    if (!withdrawChannelEnabled[channel]) {
      res.status(400).json({
        ok: false,
        error: `The selected SasaPay withdrawal channel (${channel}) is currently disabled.`
      });
      return;
    }
    const normPhone = normalizeSasaPayPhone(rawPhone, requestedCountry, channel);
    if (!normPhone.valid) {
      res.status(400).json({ ok: false, error: normPhone.error });
      return;
    }
    if (!normPhone.isKenyan) {
      res.status(400).json({
        ok: false,
        error: `SasaPay withdrawals are only supported for Kenyan destinations (+254). International withdrawals (${requestedCountry}) are not enabled.`
      });
      return;
    }
    const { minWithdraw, maxWithdraw, requireManualApprovalAbove } = sasaSettings.limits;
    if (!Number.isFinite(amount) || amount < minWithdraw || amount > maxWithdraw) {
      res.status(400).json({
        ok: false,
        error: `Withdrawal must be between KES ${minWithdraw.toLocaleString()} and KES ${maxWithdraw.toLocaleString()}.`
      });
      return;
    }
    const { fee, totalDebit, netPayout } = computeWithdrawalFee(amount, sasaSettings.limits);
    if (netPayout < 1) {
      res.status(400).json({
        ok: false,
        error: "Net payout after the withdrawal fee must be at least KES 1."
      });
      return;
    }
    const walletRec = await hydrateServerWalletFromFirestoreIfUninitialized(authUser.uid);
    const wbSummary = buildWelcomeBonusSummary(walletRec);
    if (!wbSummary.withdrawalUnlocked) {
      res.status(400).json({
        ok: false,
        code: "CASINO_WAGER_REQUIRED",
        error: `You received a real KES ${wbSummary.amount.toLocaleString()} 1st-Time Welcome Bonus. Play KES ${wbSummary.remainingWager.toLocaleString()} more in Casino games (KES ${wbSummary.casinoWagerProgress.toLocaleString()} / KES ${wbSummary.casinoWagerRequired.toLocaleString()} wagered) to unlock withdrawals.`,
        welcomeBonus: wbSummary
      });
      return;
    }
    const seenPendingWithdrawRefs = /* @__PURE__ */ new Set();
    let pendingWithdrawTotal = 0;
    for (const item of paymentLedger.values()) {
      if (item.uid === authUser.uid && item.type === "withdraw" && (item.status === "pending" || item.status === "pending_review") && !seenPendingWithdrawRefs.has(item.reference)) {
        seenPendingWithdrawRefs.add(item.reference);
        pendingWithdrawTotal += Number(item.totalDebit ?? item.amount) || 0;
      }
    }
    const realBal = Math.max(0, Number(walletRec?.realBalance) || 0);
    const fakeBal = Math.max(0, Number(walletRec?.fakeBalance) || 0);
    const availableForWithdraw = Math.max(0, realBal - pendingWithdrawTotal);
    if (!walletRec || totalDebit > availableForWithdraw) {
      res.status(400).json({
        ok: false,
        error: fakeBal > 0 && realBal >= totalDebit && availableForWithdraw < totalDebit ? `You already have reserved/pending withdrawals totaling KES ${pendingWithdrawTotal.toLocaleString()}. Available real balance: KES ${availableForWithdraw.toLocaleString()}.` : fakeBal > 0 ? `Insufficient real balance. Promo/bonus balance (KES ${fakeBal.toLocaleString()}) cannot be withdrawn. Need KES ${totalDebit.toLocaleString()}. Available: KES ${availableForWithdraw.toLocaleString()}.` : pendingWithdrawTotal > 0 ? `Insufficient available balance. Reserved pending withdrawals: KES ${pendingWithdrawTotal.toLocaleString()}. Available: KES ${availableForWithdraw.toLocaleString()}.` : `Insufficient balance. Need KES ${totalDebit.toLocaleString()}. Available: KES ${availableForWithdraw.toLocaleString()}.`
      });
      return;
    }
    const cfg = getGatewayRuntimeConfig("sasapay");
    const payoutKey = cfg.secretKey || cfg.apiKey;
    prunePaymentLedger();
    if (!cfg.withdrawConfigured || !payoutKey) {
      res.status(503).json({
        ok: false,
        code: "PAYMENT_API_NOT_CONFIGURED",
        error: "Withdrawals are disabled because SasaPay is not enabled for payouts in Admin Studio."
      });
      return;
    }
    const localPhone = normPhone.localKe || normPhone.e164;
    const internationalPhone = normPhone.normalizedSasaPay;
    const networkCode = resolveSasaPayNetworkCode(channel, normPhone.localKe);
    const reference = `SWARIOUT${Date.now()}${crypto7.randomBytes(3).toString("hex").toUpperCase()}`;
    const effectiveMerchantCode = sanitizeGatewayCredential(
      (cfg.defaultMerchantType === "till" ? cfg.tillCode || cfg.paybillCode : cfg.paybillCode || cfg.tillCode) || cfg.merchantCode
    );
    if (amount >= requireManualApprovalAbove) {
      const entry = {
        reference,
        uid: authUser.uid,
        provider: "sasapay",
        type: "withdraw",
        flow: "sasapay-b2c",
        channel,
        networkCode,
        amount,
        fee,
        totalDebit,
        phone: localPhone,
        currency: "KES",
        countryCode: "KE",
        merchantCode: effectiveMerchantCode,
        status: "pending_review",
        resultDesc: `Queued for admin approval (\u2265 KES ${requireManualApprovalAbove.toLocaleString()}). Funds reserved.`,
        updatedAt: Date.now()
      };
      savePaymentLedgerEntry(entry);
      recordFinancialAudit({
        event: "withdraw_manual_review",
        reference,
        uid: authUser.uid,
        actorEmail: authUser.email,
        channel,
        networkCode,
        amount,
        fee,
        currency: "KES",
        status: "pending_review",
        note: `Withdrawal reserved pending admin review (${internationalPhone}).`
      });
      res.json({
        ok: true,
        mode: "sasapay-live",
        status: "pending_review",
        checkoutRequestId: reference,
        normalizedPhone: internationalPhone,
        networkCode,
        fee,
        totalDebit,
        netPayout,
        message: `Withdrawal of KES ${amount.toLocaleString()} to ${internationalPhone} is queued for manual review. Funds are reserved.`
      });
      return;
    }
    const queueForPayoutProcessing = (reasonForAdmin) => {
      const queuedEntry = {
        reference,
        uid: authUser.uid,
        provider: "sasapay",
        type: "withdraw",
        flow: "sasapay-b2c",
        channel,
        networkCode,
        amount,
        fee,
        totalDebit,
        phone: localPhone,
        currency: "KES",
        countryCode: "KE",
        merchantCode: effectiveMerchantCode,
        status: "pending_review",
        resultDesc: reasonForAdmin,
        updatedAt: Date.now()
      };
      savePaymentLedgerEntry(queuedEntry);
      recordFinancialAudit({
        event: "withdraw_manual_review",
        reference,
        uid: authUser.uid,
        actorEmail: authUser.email,
        channel,
        networkCode,
        amount,
        fee,
        currency: "KES",
        status: "pending_review",
        note: reasonForAdmin
      });
      res.json({
        ok: true,
        mode: "sasapay-live",
        status: "pending_review",
        checkoutRequestId: reference,
        normalizedPhone: internationalPhone,
        networkCode,
        fee,
        totalDebit,
        netPayout,
        message: `Withdrawal request of KES ${amount.toLocaleString()} to ${internationalPhone} received! Your payout is queued for processing and will arrive shortly.`
      });
    };
    try {
      const sasaV1Base = resolveSasaPayApiV1Base(cfg.baseUrl);
      const callback = resolveGatewayCallbackUrl(cfg.callbackUrl, "/api/sasapay/callback", req);
      const sendB2c = async (forceRefresh) => {
        const token = await getSasaPayToken(sasaV1Base, cfg.apiKey, cfg.secretKey, forceRefresh);
        return fetch(`${sasaV1Base}${cfg.withdrawPath}`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            Accept: "application/json"
          },
          body: JSON.stringify({
            MerchantCode: effectiveMerchantCode,
            MerchantTransactionReference: reference,
            Amount: netPayout.toFixed(2),
            Currency: "KES",
            ReceiverNumber: internationalPhone,
            Channel: networkCode,
            Reason: "SWARI SHOP Payout",
            CallBackURL: callback
          }),
          signal: AbortSignal.timeout(15e3)
        });
      };
      let response = await sendB2c(false);
      if (response.status === 401) {
        response = await sendB2c(true);
      }
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.status === false || data.ResponseCode && data.ResponseCode !== "0") {
        const errMsg = data.detail || data.message || data.ResponseDescription || "SasaPay payout could not be initiated.";
        const isMerchantInternalErr = isSasaPayMerchantFloatError(errMsg);
        if (isMerchantInternalErr) {
          queueForPayoutProcessing(
            `Queued for payout processing \u2014 SasaPay merchant float temporarily low (${errMsg}). Admin can Approve & Pay once float is topped up or Mark Paid after manual M-Pesa transfer.`
          );
          return;
        }
        recordFinancialAudit({
          event: "withdraw_failed_reversed",
          reference,
          uid: authUser.uid,
          actorEmail: authUser.email,
          channel,
          networkCode,
          amount,
          fee,
          currency: "KES",
          status: "failed",
          note: `SasaPay rejected payout before debit (raw provider message): ${errMsg}`
        });
        res.status(response.status >= 400 ? response.status : 502).json({
          ok: false,
          error: errMsg
        });
        return;
      }
      const entry = {
        reference,
        uid: authUser.uid,
        provider: "sasapay",
        type: "withdraw",
        flow: "sasapay-b2c",
        channel,
        networkCode,
        amount,
        fee,
        totalDebit,
        phone: localPhone,
        currency: "KES",
        countryCode: "KE",
        merchantCode: effectiveMerchantCode,
        status: "pending",
        resultDesc: data.detail || "SasaPay payout accepted; awaiting confirmation.",
        updatedAt: Date.now()
      };
      savePaymentLedgerEntry(
        entry,
        [data.B2CRequestID, data.ConversationID, data.OriginatorConversationID].filter(Boolean)
      );
      recordFinancialAudit({
        event: "withdraw_requested",
        reference,
        uid: authUser.uid,
        actorEmail: authUser.email,
        channel,
        networkCode,
        amount,
        fee,
        currency: "KES",
        status: "pending",
        note: `SasaPay B2C submitted to ${internationalPhone} (Channel ${networkCode}).`
      });
      res.json({
        ok: true,
        mode: "sasapay-live",
        status: "pending",
        checkoutRequestId: reference,
        normalizedPhone: internationalPhone,
        networkCode,
        fee,
        totalDebit,
        netPayout,
        message: data.detail || `SasaPay payout submitted to ${internationalPhone} (${networkCode}).`
      });
      return;
    } catch (err) {
      const rawErr = err instanceof Error ? err.message : "SasaPay disbursement failed before debit.";
      const isMerchantInternalErr = isSasaPayMerchantFloatError(rawErr);
      if (isMerchantInternalErr) {
        queueForPayoutProcessing(
          `Queued for payout processing \u2014 SasaPay float/network delay (${rawErr}).`
        );
        return;
      }
      recordFinancialAudit({
        event: "withdraw_failed_reversed",
        reference,
        uid: authUser.uid,
        actorEmail: authUser.email,
        channel,
        networkCode,
        amount,
        fee,
        currency: "KES",
        status: "failed",
        note: rawErr
      });
      res.status(502).json({
        ok: false,
        error: rawErr
      });
    }
  });
  app.get("/api/mpesa/status/:reference", requireFirebaseAuth, async (req, res) => {
    const authUser = req.authUser;
    const reference = String(req.params.reference || "").trim();
    if (!isSafeReference(reference)) {
      res.status(400).json({ ok: false, error: "Invalid transaction reference." });
      return;
    }
    const entry = paymentLedger.get(reference);
    if (!entry || entry.uid !== authUser.uid) {
      res.status(404).json({ ok: false, error: "Transaction not found." });
      return;
    }
    const cfg = getGatewayRuntimeConfig(entry.provider || "custom");
    const payoutKey = cfg.secretKey || cfg.apiKey;
    if (entry.status === "pending" && entry.flow === "paystack-charge" && payoutKey) {
      try {
        const r = await fetch(
          `${cfg.baseUrl}/transaction/verify/${encodeURIComponent(reference)}`,
          {
            headers: { Authorization: `Bearer ${payoutKey}`, Accept: "application/json" },
            signal: AbortSignal.timeout(8e3)
          }
        );
        if (r.ok) {
          const j = await r.json();
          const st = String(j.data?.status || "").toLowerCase();
          if (st === "success") {
            entry.status = "completed";
            entry.receiptNumber = j.data?.receipt_number || j.data?.reference || entry.receiptNumber;
            entry.resultDesc = "Paystack payment confirmed.";
          } else if (st === "failed" || st === "abandoned") {
            entry.status = "failed";
            entry.resultDesc = "Paystack payment failed or was abandoned.";
          }
          entry.updatedAt = Date.now();
        }
      } catch {
      }
    } else if (entry.status === "pending" && (entry.flow === "disbursement" || entry.flow === "charges")) {
      try {
        if (entry.flow === "disbursement" && payoutKey) {
          const r = await fetch(
            `${cfg.baseUrl}${cfg.withdrawPath}/${encodeURIComponent(reference)}`,
            {
              headers: { Authorization: `Bearer ${payoutKey}` },
              signal: AbortSignal.timeout(8e3)
            }
          );
          if (r.ok) {
            const j = await r.json();
            if (j.status === "completed") {
              entry.status = "completed";
              if (j.mpesa_receipt) entry.receiptNumber = j.mpesa_receipt;
              entry.resultDesc = "M-Pesa payout delivered.";
            } else if (j.status === "failed") {
              entry.status = "failed";
              entry.resultDesc = j.failure_reason || "M-Pesa rejected payout.";
            }
            entry.updatedAt = Date.now();
          }
        } else if (entry.flow === "charges" && cfg.apiKey) {
          const r = await fetch(
            `${cfg.baseUrl}${cfg.depositPath}/${encodeURIComponent(reference)}`,
            {
              headers: { Authorization: `Bearer ${cfg.apiKey}` },
              signal: AbortSignal.timeout(8e3)
            }
          );
          if (r.ok) {
            const j = await r.json();
            if (j.status === "completed") {
              entry.status = "completed";
              entry.resultDesc = "M-Pesa payment completed.";
            } else if (j.status === "failed") {
              entry.status = "failed";
              entry.resultDesc = "M-Pesa payment cancelled or failed.";
            }
            entry.updatedAt = Date.now();
          }
        }
      } catch {
      }
    } else if (entry.status === "pending" && entry.flow === "daraja-stk" && entry.providerRef && cfg.apiKey && cfg.secretKey && cfg.shortcode && cfg.passkey) {
      try {
        const token = await getOAuthClientToken(cfg.baseUrl, cfg.apiKey, cfg.secretKey, "Daraja");
        const timestamp = formatDarajaTimestamp();
        const password = Buffer.from(`${cfg.shortcode}${cfg.passkey}${timestamp}`).toString("base64");
        const r = await fetch(`${cfg.baseUrl}/mpesa/stkpushquery/v1/query`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            BusinessShortCode: cfg.shortcode,
            Password: password,
            Timestamp: timestamp,
            CheckoutRequestID: entry.providerRef
          }),
          signal: AbortSignal.timeout(8e3)
        });
        if (r.ok) {
          const j = await r.json();
          const code = j.ResultCode !== void 0 && j.ResultCode !== null ? String(j.ResultCode) : "";
          if (code === "0") {
            entry.status = "completed";
            entry.receiptNumber = entry.receiptNumber || entry.providerRef;
            entry.resultDesc = j.ResultDesc || "M-Pesa STK Push confirmed.";
            entry.updatedAt = Date.now();
          } else if (code && code !== "4999") {
            entry.status = "failed";
            entry.resultDesc = j.ResultDesc || "M-Pesa transaction was cancelled or failed.";
            entry.updatedAt = Date.now();
          }
        }
      } catch {
      }
    } else if (entry.status === "pending" && (entry.flow === "sasapay-c2b" || entry.flow === "sasapay-checkout") && cfg.apiKey && cfg.secretKey) {
      try {
        await verifyAndFinalizeSasaPayDeposit(entry, cfg, "status-poll");
      } catch {
      }
    }
    if (entry.status === "completed" || entry.status === "failed") {
      finalizePaymentLedgerEntry(entry);
    }
    const statusWallet = playersWalletStore.get(authUser.uid) || null;
    res.json({
      ok: true,
      status: entry.status,
      receiptNumber: entry.receiptNumber,
      resultDesc: entry.resultDesc,
      walletCreditStatus: entry.walletCreditStatus,
      bonusAwarded: entry.bonusAwarded || 0,
      wallet: statusWallet,
      welcomeBonus: buildWelcomeBonusSummary(statusWallet)
    });
  });
  async function querySasaPayTransactionStatus(cfg, checkoutRequestId, merchantCode, merchantTransactionRef) {
    const primaryBase = resolveSasaPayApiV1Base(cfg.baseUrl);
    const candidateBases = [primaryBase];
    if (primaryBase.includes("sasapay.app")) {
      const altBase = primaryBase.includes("sandbox.sasapay.app") ? "https://api.sasapay.app/api/v1" : "https://sandbox.sasapay.app/api/v1";
      if (!candidateBases.includes(altBase)) candidateBases.push(altBase);
    }
    const effectiveMerchant = String(
      merchantCode || cfg.paybillCode || cfg.tillCode || cfg.merchantCode || ""
    ).trim();
    const mtr = String(merchantTransactionRef || "").trim();
    const callbackUrl = resolveGatewayCallbackUrl(cfg.callbackUrl, "/api/sasapay/callback");
    const postJson = async (targetBase, endpoint, body) => {
      const doReq = async (forceRefresh) => {
        const token = await getSasaPayToken(targetBase, cfg.apiKey, cfg.secretKey, forceRefresh);
        return fetch(`${targetBase}${endpoint}`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            Accept: "application/json"
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(1e4)
        });
      };
      let res = await doReq(false);
      if (res.status === 401) {
        clearSasaPayTokenCache();
        res = await doReq(true);
      }
      const json = await res.json().catch(() => ({}));
      return { res, json };
    };
    let lastHttpStatus = 0;
    let lastError = "";
    try {
      if (mtr) {
        for (const base of candidateBases) {
          try {
            const { res: res2, json: json2 } = await postJson(base, "/transactions/status/", {
              MerchantCode: effectiveMerchant,
              MerchantTransactionReference: mtr
            });
            lastHttpStatus = res2.status;
            if (res2.ok && json2.status !== false && json2.data && typeof json2.data === "object") {
              const parsed2 = extractSasaPayStatusResult(json2);
              return { ...parsed2, httpStatus: res2.status };
            }
            if (res2.status === 404 || res2.status === 401 || res2.status === 403) {
              lastError = `HTTP ${res2.status}: ${String(json2.message || json2.detail || "Not found")}`;
              continue;
            }
            if (res2.ok && json2.status === false) {
              lastError = String(json2.message || json2.detail || "Transaction not finalized yet.");
            }
          } catch (err) {
            lastError = err instanceof Error ? err.message : "Network error";
          }
        }
      }
      const fallbackBody = {
        MerchantCode: effectiveMerchant,
        CallbackUrl: callbackUrl
      };
      if (checkoutRequestId) fallbackBody.CheckoutRequestId = checkoutRequestId;
      if (mtr) fallbackBody.MerchantTransactionReference = mtr;
      const { res, json } = await postJson(primaryBase, "/transactions/status-query/", fallbackBody);
      lastHttpStatus = res.status;
      if (!res.ok) {
        const errDetails = json.errors ? ` ${JSON.stringify(json.errors)}` : "";
        const errText = `${String(json.detail || json.message || json.ResponseDescription || `HTTP ${res.status}`).trim()}${errDetails}`;
        return {
          status: "pending",
          merchantCode: effectiveMerchant,
          referenceCandidates: [],
          receiptNumber: "",
          amount: void 0,
          currency: "",
          resultCode: String(res.status),
          resultDesc: `SasaPay status check pending (HTTP ${res.status}: ${errText})`,
          statusText: "pending",
          paidFlag: void 0,
          httpStatus: res.status,
          error: lastError || `HTTP ${res.status}: ${errText}`
        };
      }
      const msg = String(json.message || json.Message || "").trim();
      if (/check your callback url/i.test(msg)) {
        return {
          status: "pending",
          merchantCode: effectiveMerchant,
          referenceCandidates: [],
          receiptNumber: "",
          amount: void 0,
          currency: "",
          resultCode: "",
          resultDesc: lastError || "Awaiting confirmation from SasaPay.",
          statusText: "pending",
          paidFlag: void 0,
          httpStatus: res.status
        };
      }
      const parsed = extractSasaPayStatusResult(json);
      return { ...parsed, httpStatus: res.status };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "SasaPay status network error.";
      return {
        status: "pending",
        merchantCode: effectiveMerchant,
        referenceCandidates: [],
        receiptNumber: "",
        amount: void 0,
        currency: "",
        resultCode: "",
        resultDesc: `Verification temporarily unavailable: ${msg}`,
        statusText: "pending",
        paidFlag: void 0,
        httpStatus: lastHttpStatus,
        error: msg
      };
    }
  }
  async function verifyAndFinalizeSasaPayDeposit(entry, cfg, sourceLabel) {
    if (entry.status !== "pending") {
      return {
        finalized: true,
        verification: {
          action: entry.status === "completed" ? "duplicate" : "fail",
          checks: entry.verificationChecks || {
            providerConfirmed: entry.status === "completed",
            merchantMatches: true,
            referenceMatches: true,
            amountMatches: true,
            currencyMatches: true,
            receiptPresent: Boolean(entry.receiptNumber),
            notAlreadyCredited: entry.status !== "completed"
          },
          failedChecks: [],
          reason: entry.resultDesc || `Already finalized (${entry.status}).`,
          receiptNumber: entry.receiptNumber || "",
          amount: entry.amount,
          currency: entry.currency || "KES",
          merchantCode: entry.merchantCode || ""
        },
        reason: entry.resultDesc || `Already finalized (${entry.status}).`,
        httpStatus: 200
      };
    }
    if (inFlightVerificationRefs.has(entry.reference)) {
      return {
        finalized: false,
        verification: {
          action: "pending",
          checks: {
            providerConfirmed: false,
            merchantMatches: true,
            referenceMatches: true,
            amountMatches: true,
            currencyMatches: true,
            receiptPresent: false,
            notAlreadyCredited: true
          },
          failedChecks: ["providerConfirmed"],
          reason: "Verification already in progress.",
          receiptNumber: entry.receiptNumber || "",
          amount: entry.amount,
          currency: entry.currency || "KES",
          merchantCode: entry.merchantCode || ""
        },
        reason: "Verification already in progress.",
        httpStatus: 200
      };
    }
    inFlightVerificationRefs.add(entry.reference);
    try {
      const expectedMerchantCodes = [
        entry.merchantCode,
        cfg.merchantCode,
        cfg.paybillCode,
        cfg.tillCode
      ].map((c) => String(c || "").trim()).filter(Boolean);
      const queryRes = await querySasaPayTransactionStatus(
        cfg,
        entry.providerRef || entry.reference,
        entry.merchantCode || cfg.paybillCode || cfg.tillCode || cfg.merchantCode,
        entry.merchantTransactionRef || entry.reference
      );
      entry.lastCheckedAtIso = (/* @__PURE__ */ new Date()).toISOString();
      const walletRec = playersWalletStore.get(entry.uid);
      const alreadyCredited = Boolean(
        entry.creditedOnServer || walletRec?.creditedPaymentRefs?.includes(entry.reference)
      );
      const receiptOwner = queryRes.receiptNumber ? usedProviderReceipts.get(queryRes.receiptNumber) : void 0;
      const receiptAlreadyUsed = Boolean(receiptOwner && receiptOwner !== entry.reference);
      const verification = evaluateSasaPayVerification({
        queryStatus: queryRes,
        expectedReference: entry.reference,
        expectedAliases: [
          ...entry.providerRef ? [entry.providerRef] : [],
          ...entry.merchantTransactionRef ? [entry.merchantTransactionRef] : [],
          ...Array.isArray(entry.providerAliases) ? entry.providerAliases : []
        ],
        expectedAmount: entry.amount,
        expectedCurrency: entry.currency || "KES",
        expectedMerchantCodes,
        alreadyCredited,
        receiptAlreadyUsed
      });
      entry.verificationChecks = verification.checks;
      if (verification.action === "credit") {
        entry.status = "completed";
        entry.receiptNumber = verification.receiptNumber;
        entry.resultDesc = verification.reason;
        entry.verificationError = void 0;
        entry.updatedAt = Date.now();
        usedProviderReceipts.set(verification.receiptNumber, entry.reference);
        finalizePaymentLedgerEntry(entry);
        recordFinancialAudit({
          event: "deposit_completed",
          reference: entry.reference,
          uid: entry.uid,
          channel: entry.channel,
          networkCode: entry.networkCode,
          amount: entry.amount,
          currency: entry.currency || "KES",
          status: "completed",
          note: `Verified via SasaPay API (${sourceLabel}) \xB7 Receipt ${verification.receiptNumber}.`
        });
        return { finalized: true, verification, reason: verification.reason, httpStatus: queryRes.httpStatus };
      }
      if (verification.action === "fail") {
        entry.status = "failed";
        entry.resultDesc = verification.reason;
        entry.verificationError = verification.reason;
        entry.updatedAt = Date.now();
        finalizePaymentLedgerEntry(entry);
        recordFinancialAudit({
          event: "deposit_failed",
          reference: entry.reference,
          uid: entry.uid,
          channel: entry.channel,
          networkCode: entry.networkCode,
          amount: entry.amount,
          currency: entry.currency || "KES",
          status: "failed",
          note: `Verification failed (${sourceLabel}): ${verification.reason}`
        });
        return { finalized: true, verification, reason: verification.reason, httpStatus: queryRes.httpStatus };
      }
      if (verification.action === "duplicate") {
        entry.verificationError = verification.reason;
        entry.updatedAt = Date.now();
        persistPaymentLedgerSync();
        return { finalized: true, verification, reason: verification.reason, httpStatus: queryRes.httpStatus };
      }
      entry.resultDesc = queryRes.error ? `Verification pending (${queryRes.error})` : verification.reason || "Still pending confirmation from SasaPay.";
      entry.verificationError = queryRes.error || (verification.failedChecks.length > 0 && verification.failedChecks[0] !== "providerConfirmed" ? verification.reason : void 0);
      entry.updatedAt = Date.now();
      persistPaymentLedgerSync();
      return { finalized: false, verification, reason: entry.resultDesc, httpStatus: queryRes.httpStatus };
    } finally {
      inFlightVerificationRefs.delete(entry.reference);
    }
  }
  const handleSasaPayNotification = async (req, res) => {
    const forwardedFor = String(req.headers["x-forwarded-for"] || "").split(",")[0]?.trim();
    const remoteIp = (forwardedFor || String(req.ip || req.socket.remoteAddress || "")).replace(/^::ffff:/, "");
    const sasaCfg = getGatewayRuntimeConfig("sasapay");
    const sigHeader = String(req.headers["x-sasapay-signature"] || req.headers["x-webhook-signature"] || "").trim();
    const rawPayload = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
    const sigCheck = verifySasaPayWebhookSignature({
      rawPayload,
      signatureHeader: sigHeader,
      dedicatedWebhookSecret: sasaCfg.webhookSecret
    });
    const parsedCb = parseSasaPayCallbackPayload(req.body);
    const primaryRef = parsedCb.primaryReference;
    if (sigCheck.rejected) {
      recordPaymentCallbackLog({
        provider: "sasapay",
        reference: primaryRef,
        sourceIp: remoteIp,
        hmacValid: false,
        outcome: "rejected",
        statusCode: 401,
        amount: parsedCb.amount,
        note: sigCheck.reason
      });
      res.status(401).json({ ok: false, error: sigCheck.reason });
      return;
    }
    const entry = parsedCb.referenceCandidates.map((key) => paymentLedger.get(key)).find(Boolean);
    if (!entry || entry.provider !== "sasapay") {
      recordPaymentCallbackLog({
        provider: "sasapay",
        reference: primaryRef,
        sourceIp: remoteIp,
        hmacValid: sigCheck.valid,
        outcome: "unknown",
        statusCode: 200,
        amount: parsedCb.amount,
        note: `Callback received for unknown reference (${primaryRef || "missing"}).`
      });
      res.status(200).json({ ok: true, received: true, matched: false });
      return;
    }
    entry.callbackCount = (entry.callbackCount || 0) + 1;
    entry.lastCallbackAtIso = (/* @__PURE__ */ new Date()).toISOString();
    const newAliases = [
      parsedCb.checkoutRequestId,
      parsedCb.merchantTransactionRef,
      ...parsedCb.referenceCandidates
    ].filter(Boolean);
    if (newAliases.length > 0) {
      const aliasSet = new Set(Array.isArray(entry.providerAliases) ? entry.providerAliases : []);
      for (const al of newAliases) {
        paymentLedger.set(al, entry);
        aliasSet.add(al);
      }
      entry.providerAliases = Array.from(aliasSet);
    }
    if (entry.status !== "pending") {
      recordPaymentCallbackLog({
        provider: "sasapay",
        reference: entry.reference,
        sourceIp: remoteIp,
        hmacValid: sigCheck.valid,
        outcome: "duplicate",
        statusCode: 200,
        amount: parsedCb.amount,
        note: `Duplicate ignored; already ${entry.status}.`
      });
      recordFinancialAudit({
        event: "callback_duplicate_ignored",
        reference: entry.reference,
        uid: entry.uid,
        channel: entry.channel,
        amount: entry.amount,
        currency: entry.currency || "KES",
        status: entry.status,
        note: `Duplicate callback ignored from ${remoteIp}; status already ${entry.status}.`
      });
      persistPaymentLedgerSync();
      res.status(200).json({ ok: true, received: true, duplicate: true });
      return;
    }
    if (entry.type === "deposit") {
      if (!sasaCfg.apiKey || !sasaCfg.secretKey) {
        recordPaymentCallbackLog({
          provider: "sasapay",
          reference: entry.reference,
          sourceIp: remoteIp,
          hmacValid: sigCheck.valid,
          outcome: "pending",
          statusCode: 200,
          amount: parsedCb.amount,
          note: "Callback received; awaiting SasaPay API credentials to verify."
        });
        persistPaymentLedgerSync();
        res.status(200).json({ ok: true, received: true, verifiedViaApi: false, status: "pending" });
        return;
      }
      const outcome = await verifyAndFinalizeSasaPayDeposit(entry, sasaCfg, `callback:${remoteIp}`);
      recordPaymentCallbackLog({
        provider: "sasapay",
        reference: entry.reference,
        sourceIp: remoteIp,
        hmacValid: sigCheck.valid,
        outcome: outcome.verification.action === "credit" ? "completed" : outcome.verification.action === "fail" ? "failed" : outcome.verification.action === "duplicate" ? "duplicate" : "pending",
        statusCode: 200,
        amount: outcome.verification.amount ?? parsedCb.amount,
        note: outcome.verification.action === "credit" ? `API verified (${outcome.verification.receiptNumber}).` : `Callback received; API check: ${outcome.reason}`
      });
      if (!outcome.finalized) {
        schedulePendingPaymentPoll(entry);
      }
      res.status(200).json({
        ok: true,
        received: true,
        verifiedViaApi: outcome.finalized,
        status: entry.status
      });
      return;
    }
    const allowedMerchantCodes = new Set(
      [sasaCfg.merchantCode, sasaCfg.paybillCode, sasaCfg.tillCode].map((c) => String(c || "").trim()).filter(Boolean)
    );
    const merchantOk = !parsedCb.merchantCode || allowedMerchantCodes.size === 0 || allowedMerchantCodes.has(parsedCb.merchantCode);
    const expectedNetPayout = Math.max(0, Number((entry.amount - (entry.fee || 0)).toFixed(2)));
    const amountOk = parsedCb.amount !== void 0 && Number.isFinite(parsedCb.amount) && (Math.abs(parsedCb.amount - expectedNetPayout) < 0.01 || Math.abs(parsedCb.amount - entry.amount) < 0.01);
    const completedSet = /* @__PURE__ */ new Set(["success", "successful", "completed", "paid", "settled"]);
    const pendingSet = /* @__PURE__ */ new Set(["pending", "processing", "initiated", "queued", "in_progress", "in progress"]);
    const failedSet = /* @__PURE__ */ new Set(["failed", "fail", "cancelled", "canceled", "expired", "rejected", "reversed"]);
    const isPendingCb = pendingSet.has(parsedCb.statusText);
    if ((parsedCb.resultCode === "0" || completedSet.has(parsedCb.statusText) || parsedCb.paidFlag === true) && merchantOk && amountOk && !failedSet.has(parsedCb.statusText) && !isPendingCb) {
      entry.status = "completed";
      entry.receiptNumber = parsedCb.receiptNumber || entry.receiptNumber;
      entry.resultDesc = parsedCb.resultDesc || "SasaPay payout confirmed.";
      recordPaymentCallbackLog({
        provider: "sasapay",
        reference: entry.reference,
        sourceIp: remoteIp,
        hmacValid: sigCheck.valid,
        outcome: "completed",
        statusCode: 200,
        amount: parsedCb.amount,
        note: `Payout confirmed (${entry.receiptNumber || entry.reference}).`
      });
    } else if (!isPendingCb && (parsedCb.resultCode && parsedCb.resultCode !== "0" || failedSet.has(parsedCb.statusText))) {
      entry.status = "failed";
      entry.resultDesc = parsedCb.resultDesc || "SasaPay payout failed or was rejected.";
      recordPaymentCallbackLog({
        provider: "sasapay",
        reference: entry.reference,
        sourceIp: remoteIp,
        hmacValid: sigCheck.valid,
        outcome: "failed",
        statusCode: 200,
        amount: parsedCb.amount,
        note: entry.resultDesc
      });
    } else {
      recordPaymentCallbackLog({
        provider: "sasapay",
        reference: entry.reference,
        sourceIp: remoteIp,
        hmacValid: sigCheck.valid,
        outcome: "pending",
        statusCode: 200,
        note: `Non-final payout callback (code=${parsedCb.resultCode || "none"}, status=${parsedCb.statusText || "none"}).`
      });
    }
    entry.updatedAt = Date.now();
    finalizePaymentLedgerEntry(entry);
    if (entry.status === "completed") {
      recordFinancialAudit({
        event: "withdraw_completed",
        reference: entry.reference,
        uid: entry.uid,
        channel: entry.channel,
        networkCode: entry.networkCode,
        amount: entry.amount,
        fee: entry.fee,
        currency: entry.currency || "KES",
        status: "completed",
        note: entry.resultDesc
      });
    } else if (entry.status === "failed") {
      recordFinancialAudit({
        event: "withdraw_failed_reversed",
        reference: entry.reference,
        uid: entry.uid,
        channel: entry.channel,
        networkCode: entry.networkCode,
        amount: entry.amount,
        fee: entry.fee,
        currency: entry.currency || "KES",
        status: "failed",
        note: entry.resultDesc
      });
    }
    res.status(200).json({ ok: true, received: true });
  };
  app.get("/api/sasapay/callback", (_req, res) => {
    res.json({ ok: true, endpoint: "sasapay-callback", status: "ready" });
  });
  app.get("/api/sasapay/ipn", (_req, res) => {
    res.json({ ok: true, endpoint: "sasapay-ipn", status: "ready" });
  });
  app.post("/api/sasapay/callback", handleSasaPayNotification);
  app.post("/api/sasapay/ipn", handleSasaPayNotification);
  app.get("/api/daraja/callback", (_req, res) => {
    res.json({ ok: true, endpoint: "daraja-callback", status: "ready" });
  });
  app.post("/api/daraja/callback", (req, res) => {
    const body = req.body || {};
    const stk = body.Body?.stkCallback;
    const b2c = body.Result;
    const candidates = [
      stk?.CheckoutRequestID,
      stk?.MerchantRequestID,
      b2c?.OriginatorConversationID,
      b2c?.ConversationID
    ].map((v) => String(v || "").trim()).filter(Boolean);
    const entry = candidates.map((key) => paymentLedger.get(key)).find(Boolean);
    if (!entry || entry.provider !== "daraja") {
      res.status(404).json({ ok: false, error: "Daraja transaction reference not found." });
      return;
    }
    if (entry.status !== "pending") {
      res.json({ ResultCode: 0, ResultDesc: "Accepted" });
      return;
    }
    const resultCode = Number(stk?.ResultCode ?? b2c?.ResultCode ?? -1);
    if (resultCode === 0) {
      entry.status = "completed";
      const metaItems = stk?.CallbackMetadata?.Item || [];
      const receiptItem = metaItems.find((i) => i.Name === "MpesaReceiptNumber");
      entry.receiptNumber = String(receiptItem?.Value || b2c?.TransactionID || "") || void 0;
      entry.resultDesc = "M-Pesa confirmed via Daraja.";
    } else {
      entry.status = "failed";
      entry.resultDesc = String(stk?.ResultDesc || b2c?.ResultDesc || "Daraja transaction cancelled or failed.");
    }
    entry.updatedAt = Date.now();
    finalizePaymentLedgerEntry(entry);
    res.json({ ResultCode: 0, ResultDesc: "Accepted" });
  });
  app.get("/api/custom/callback", (_req, res) => {
    res.json({ ok: true, endpoint: "custom-callback", status: "ready" });
  });
  app.post("/api/custom/callback", (req, res) => {
    const cCfg = getGatewayRuntimeConfig("custom");
    const sigHeader = String(req.headers["x-webhook-signature"] || req.headers["x-signature"] || "");
    const rawPayload = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
    if (cCfg.webhookSecret) {
      const expected = crypto7.createHmac("sha256", cCfg.webhookSecret).update(rawPayload).digest("hex");
      if (!safeHexCompare(sigHeader, expected)) {
        res.status(401).json({ ok: false, error: "Invalid webhook signature." });
        return;
      }
    }
    const body = req.body || {};
    const ref = String(body.reference || body.checkoutRequestId || "").trim();
    const entry = ref ? paymentLedger.get(ref) : void 0;
    if (!entry || entry.provider !== "custom") {
      res.status(404).json({ ok: false, error: "Reference not found." });
      return;
    }
    const st = String(body.status || "").toLowerCase();
    if (st === "completed" || st === "success") {
      entry.status = "completed";
      entry.receiptNumber = String(body.mpesa_receipt || body.receiptNumber || "") || void 0;
      entry.resultDesc = "Payment confirmed.";
    } else if (st === "failed" || st === "cancelled") {
      entry.status = "failed";
      entry.resultDesc = String(body.failure_reason || body.message || "Transaction failed.");
    }
    entry.updatedAt = Date.now();
    finalizePaymentLedgerEntry(entry);
    res.json({ ok: true, received: true });
  });
  app.get("/api/paystack/webhook", (_req, res) => {
    res.json({ ok: true, endpoint: "paystack-webhook", status: "ready" });
  });
  app.post("/api/paystack/webhook", (req, res) => {
    const psCfg = getGatewayRuntimeConfig("paystack");
    const sigHeader = String(req.headers["x-paystack-signature"] || "");
    const secret = psCfg.secretKey || psCfg.webhookSecret;
    const rawPayload = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
    if (secret) {
      const expected = crypto7.createHmac("sha512", secret).update(rawPayload).digest("hex");
      if (!safeHexCompare(sigHeader, expected)) {
        res.status(401).json({ ok: false, error: "Invalid Paystack signature." });
        return;
      }
    }
    const body = req.body || {};
    const ev = String(body.event || "").toLowerCase();
    const candidates = [body.data?.reference, body.data?.transfer_code].map((v) => String(v || "").trim()).filter(Boolean);
    const entry = candidates.map((k) => paymentLedger.get(k)).find(Boolean);
    if (entry && entry.provider === "paystack" && entry.status === "pending") {
      if (ev === "charge.success" || ev === "transfer.success") {
        entry.status = "completed";
        entry.resultDesc = "Paystack confirmed transaction.";
      } else if (ev === "transfer.failed" || ev === "transfer.reversed" || ev === "charge.failed") {
        entry.status = "failed";
        entry.resultDesc = "Paystack transaction failed or reversed.";
      }
      entry.updatedAt = Date.now();
      finalizePaymentLedgerEntry(entry);
    }
    res.json({ ok: true, received: true });
  });
  app.all("/api/paystack/callback", async (req, res) => {
    const ref = String(req.query.reference || req.query.trxref || req.body?.reference || "").trim().slice(0, 120);
    const entry = ref ? paymentLedger.get(ref) : void 0;
    if (entry && entry.provider === "paystack" && entry.status === "pending") {
      const psCfg = getGatewayRuntimeConfig("paystack");
      const secret = psCfg.secretKey || psCfg.apiKey;
      if (secret) {
        try {
          const verifyRes = await fetch(
            `${psCfg.baseUrl}/transaction/verify/${encodeURIComponent(ref)}`,
            { headers: { Authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(8e3) }
          );
          if (verifyRes.ok) {
            const j = await verifyRes.json();
            if (j.data?.status === "success") {
              const paidMajor = typeof j.data.amount === "number" ? Number((j.data.amount / 100).toFixed(2)) : entry.amount;
              if (Math.abs(paidMajor - entry.amount) < 0.01) {
                entry.status = "completed";
                entry.receiptNumber = String(j.data.reference || j.data.id || ref);
                entry.resultDesc = "Paystack verified transaction.";
                entry.updatedAt = Date.now();
                finalizePaymentLedgerEntry(entry);
              }
            }
          }
        } catch {
        }
      }
    }
    if (req.method === "GET") {
      const safeParam = ref ? `&reference=${encodeURIComponent(ref)}` : "";
      res.redirect(`/?wallet=verified${safeParam}`);
      return;
    }
    res.json({ ok: true, received: true });
  });
  app.post("/api/astropay/deposit", requireFirebaseAuth, async (req, res) => {
    const authUser = req.authUser;
    const cfg = getGatewayRuntimeConfig("astropay");
    if (!cfg.depositConfigured) {
      res.status(503).json({
        ok: false,
        code: "PAYMENT_API_NOT_CONFIGURED",
        error: "AstroPay deposits are disabled until API Key & Secret Key are enabled in Admin Studio."
      });
      return;
    }
    const rawAmount = parsePaymentAmount(req.body?.amount);
    if (!Number.isFinite(rawAmount) || rawAmount < 1 || rawAmount > 25e4) {
      res.status(400).json({ ok: false, error: "Deposit amount must be between 1 and 250,000." });
      return;
    }
    const amount = Number(rawAmount.toFixed(2));
    const requestedCountry = String(req.body?.countryCode || "KE").trim().toUpperCase().slice(0, 2) || "KE";
    const requestedCurrency = String(req.body?.currency || "USD").trim().toUpperCase().slice(0, 3) || "USD";
    const rawPhone = String(req.body?.phone || "").trim().slice(0, 32);
    const reference = `SWARIAP${Date.now()}${crypto7.randomBytes(3).toString("hex").toUpperCase()}`;
    const astroBase = resolveAstroPayBaseUrl(cfg.baseUrl, cfg.environment);
    const callbackUrl = resolveGatewayCallbackUrl(cfg.callbackUrl, "/api/astropay/callback", req);
    const redirectUrl = `${getPublicAppOrigin(req)}/api/astropay/return?ref=${encodeURIComponent(reference)}`;
    const result = await initAstroPayDeposit({
      baseUrl: astroBase,
      apiKey: cfg.apiKey,
      secretKey: cfg.secretKey,
      depositPath: cfg.depositPath,
      amount,
      currency: requestedCurrency,
      country: requestedCountry,
      merchantDepositId: reference,
      merchantUserId: authUser.uid,
      callbackUrl,
      redirectUrl,
      description: "SWARI SHOP"
    });
    if (!result.ok || !result.url) {
      recordFinancialAudit({
        event: "deposit_failed",
        reference,
        uid: authUser.uid,
        actorEmail: authUser.email,
        amount,
        currency: requestedCurrency,
        status: "failed",
        note: result.error || "AstroPay deposit init failed."
      });
      res.status(502).json({
        ok: false,
        error: result.error || "AstroPay could not start your deposit."
      });
      return;
    }
    const entry = {
      reference,
      providerRef: result.depositId || reference,
      uid: authUser.uid,
      provider: "astropay",
      type: "deposit",
      flow: "astropay-deposit",
      amount,
      creditedAmount: amount,
      fee: 0,
      phone: rawPhone,
      currency: requestedCurrency,
      countryCode: requestedCountry,
      checkoutUrl: result.url,
      status: "pending",
      resultDesc: "AstroPay checkout started. Complete payment to credit your wallet.",
      updatedAt: Date.now()
    };
    savePaymentLedgerEntry(entry, result.depositId);
    recordFinancialAudit({
      event: "deposit_initiated",
      reference,
      uid: authUser.uid,
      actorEmail: authUser.email,
      amount,
      currency: requestedCurrency,
      status: "pending",
      note: `AstroPay checkout initiated (${requestedCountry}/${requestedCurrency}).`
    });
    res.json({
      ok: true,
      mode: cfg.environment === "production" ? "astropay-live" : "astropay-sandbox",
      status: "pending",
      checkoutRequestId: reference,
      authorizationUrl: result.url,
      creditedAmount: amount,
      currency: requestedCurrency,
      message: `Complete your ${requestedCurrency} ${amount.toLocaleString()} SWARI SHOP payment on AstroPay.`
    });
  });
  app.post("/api/astropay/withdraw", requireFirebaseAuth, async (req, res) => {
    const authUser = req.authUser;
    const cfg = getGatewayRuntimeConfig("astropay");
    if (!cfg.withdrawConfigured) {
      res.status(503).json({
        ok: false,
        code: "PAYMENT_API_NOT_CONFIGURED",
        error: "AstroPay withdrawals are disabled until enabled in Admin Studio."
      });
      return;
    }
    const rawAmount = parsePaymentAmount(req.body?.amount);
    if (!Number.isFinite(rawAmount) || rawAmount < 1 || rawAmount > 25e4) {
      res.status(400).json({ ok: false, error: "Withdrawal amount must be between 1 and 250,000." });
      return;
    }
    const amount = Number(rawAmount.toFixed(2));
    const requestedCountry = String(req.body?.countryCode || "KE").trim().toUpperCase().slice(0, 2) || "KE";
    const requestedCurrency = String(req.body?.currency || "USD").trim().toUpperCase().slice(0, 3) || "USD";
    const rawPhone = String(req.body?.phone || "").trim().slice(0, 32);
    const walletRec = await hydrateServerWalletFromFirestoreIfUninitialized(authUser.uid);
    const wbSummary = buildWelcomeBonusSummary(walletRec);
    if (!wbSummary.withdrawalUnlocked) {
      res.status(400).json({
        ok: false,
        code: "CASINO_WAGER_REQUIRED",
        error: `You received a real KES ${wbSummary.amount.toLocaleString()} 1st-Time Welcome Bonus. Play KES ${wbSummary.remainingWager.toLocaleString()} more in Casino games (KES ${wbSummary.casinoWagerProgress.toLocaleString()} / KES ${wbSummary.casinoWagerRequired.toLocaleString()} wagered) to unlock withdrawals.`,
        welcomeBonus: wbSummary
      });
      return;
    }
    const seenPending = /* @__PURE__ */ new Set();
    let pendingWithdrawTotal = 0;
    for (const item of paymentLedger.values()) {
      if (item.uid === authUser.uid && item.type === "withdraw" && (item.status === "pending" || item.status === "pending_review") && !seenPending.has(item.reference)) {
        seenPending.add(item.reference);
        pendingWithdrawTotal += Number(item.totalDebit ?? item.amount) || 0;
      }
    }
    const realBal = Math.max(0, Number(walletRec?.realBalance) || 0);
    const availableForWithdraw = Math.max(0, realBal - pendingWithdrawTotal);
    if (!walletRec || amount > availableForWithdraw) {
      res.status(400).json({
        ok: false,
        error: `Insufficient available real balance. Available: ${availableForWithdraw.toLocaleString()}.`
      });
      return;
    }
    const reference = `SWARIAPOUT${Date.now()}${crypto7.randomBytes(3).toString("hex").toUpperCase()}`;
    const astroBase = resolveAstroPayBaseUrl(cfg.baseUrl, cfg.environment);
    const callbackUrl = resolveGatewayCallbackUrl(cfg.callbackUrl, "/api/astropay/callback", req);
    const result = await initAstroPayCashout({
      baseUrl: astroBase,
      apiKey: cfg.apiKey,
      secretKey: cfg.secretKey,
      withdrawPath: cfg.withdrawPath,
      amount,
      currency: requestedCurrency,
      country: requestedCountry,
      merchantCashoutId: reference,
      merchantUserId: authUser.uid,
      callbackUrl,
      phone: rawPhone || void 0
    });
    if (!result.ok) {
      recordFinancialAudit({
        event: "withdraw_failed_reversed",
        reference,
        uid: authUser.uid,
        actorEmail: authUser.email,
        amount,
        currency: requestedCurrency,
        status: "failed",
        note: result.error || "AstroPay cashout failed."
      });
      res.status(502).json({ ok: false, error: result.error || "AstroPay cashout failed." });
      return;
    }
    const entry = {
      reference,
      providerRef: result.cashoutId || reference,
      uid: authUser.uid,
      provider: "astropay",
      type: "withdraw",
      flow: "astropay-cashout",
      amount,
      fee: 0,
      totalDebit: amount,
      phone: rawPhone,
      currency: requestedCurrency,
      countryCode: requestedCountry,
      status: "pending",
      resultDesc: `AstroPay payout initiated (${result.status || "PENDING"}).`,
      updatedAt: Date.now()
    };
    savePaymentLedgerEntry(entry, result.cashoutId);
    res.json({
      ok: true,
      mode: cfg.environment === "production" ? "astropay-live" : "astropay-sandbox",
      status: "pending",
      checkoutRequestId: reference,
      message: `AstroPay payout of ${requestedCurrency} ${amount.toLocaleString()} submitted.`
    });
  });
  app.post("/api/astropay/callback", (req, res) => {
    const cfg = getGatewayRuntimeConfig("astropay");
    const sigHeader = String(req.headers["signature"] || req.headers["x-astropay-signature"] || "");
    const rawPayload = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
    const secret = cfg.webhookSecret || cfg.secretKey;
    const verification = verifyAstroPayWebhookSignature({
      rawPayload,
      signatureHeader: sigHeader,
      secretKey: secret
    });
    if (verification.rejected) {
      res.status(401).json({ ok: false, error: "Invalid AstroPay signature." });
      return;
    }
    const parsed = parseAstroPayCallbackPayload(req.body);
    const entry = (parsed.merchantRef ? paymentLedger.get(parsed.merchantRef) : void 0) || (parsed.providerRef ? paymentLedger.get(parsed.providerRef) : void 0);
    if (entry && entry.provider === "astropay" && (entry.status === "pending" || entry.status === "pending_review")) {
      if (parsed.statusNormalized === "approved") {
        const expectedAmt = Number(entry.creditedAmount ?? entry.amount);
        if (entry.type === "deposit" && parsed.amount !== void 0 && Math.abs(parsed.amount - expectedAmt) > 0.05) {
          entry.verificationError = `AstroPay amount mismatch: expected ${expectedAmt}, got ${parsed.amount}.`;
          entry.status = "pending_review";
        } else {
          entry.status = "completed";
          entry.receiptNumber = parsed.providerRef || entry.providerRef || entry.reference;
          entry.resultDesc = "AstroPay confirmed transaction.";
        }
      } else if (parsed.statusNormalized === "failed") {
        entry.status = "failed";
        entry.resultDesc = `AstroPay transaction ${parsed.statusRaw || "failed"}.`;
      }
      entry.callbackCount = (entry.callbackCount || 0) + 1;
      entry.updatedAt = Date.now();
      finalizePaymentLedgerEntry(entry);
    }
    res.status(200).json({ ok: true, received: true });
  });
  app.get("/api/astropay/status/:ref", requireFirebaseAuth, async (req, res) => {
    const authUser = req.authUser;
    const ref = String(req.params.ref || "").trim().slice(0, 120);
    const entry = paymentLedger.get(ref);
    if (!entry || entry.provider !== "astropay") {
      res.status(404).json({ ok: false, error: "AstroPay transaction not found." });
      return;
    }
    if (entry.uid !== authUser.uid && !isServerAdminEmail(authUser.email)) {
      res.status(403).json({ ok: false, error: "Forbidden." });
      return;
    }
    if (entry.type === "deposit" && entry.status === "pending" && entry.providerRef) {
      const cfg = getGatewayRuntimeConfig("astropay");
      if (cfg.apiKey && cfg.secretKey) {
        const live = await checkAstroPayDepositStatus({
          baseUrl: resolveAstroPayBaseUrl(cfg.baseUrl, cfg.environment),
          apiKey: cfg.apiKey,
          secretKey: cfg.secretKey,
          depositExternalId: entry.providerRef
        });
        if (live.ok) {
          const norm = normalizeAstroPayStatus(live.status);
          if (norm === "approved") {
            const expectedAmt = Number(entry.creditedAmount ?? entry.amount);
            if (live.amount === void 0 || Math.abs(live.amount - expectedAmt) <= 0.05) {
              entry.status = "completed";
              entry.receiptNumber = entry.providerRef || entry.reference;
              entry.resultDesc = "AstroPay deposit confirmed.";
              entry.updatedAt = Date.now();
              finalizePaymentLedgerEntry(entry);
            }
          } else if (norm === "failed") {
            entry.status = "failed";
            entry.resultDesc = `AstroPay deposit ${live.status || "failed"}.`;
            entry.updatedAt = Date.now();
            finalizePaymentLedgerEntry(entry);
          }
        }
      }
    }
    const walletRec = playersWalletStore.get(entry.uid) || null;
    res.json({
      ok: true,
      status: entry.status,
      receiptNumber: entry.receiptNumber,
      resultDesc: entry.resultDesc,
      bonusAwarded: entry.bonusAwarded || 0,
      wallet: walletRec ? { balance: walletRec.balance, realBalance: walletRec.realBalance, fakeBalance: walletRec.fakeBalance } : null,
      welcomeBonus: buildWelcomeBonusSummary(walletRec)
    });
  });
  app.get("/api/astropay/return", (req, res) => {
    const ref = String(req.query.ref || "").trim().slice(0, 120);
    const safeParam = ref ? `&reference=${encodeURIComponent(ref)}` : "";
    res.redirect(`/?wallet=astropay${safeParam}`);
  });
  app.get("/api/admin/sms/config", requireFirebaseAuth, requireAdminAuth, (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true, config: getPublicSmsConfig() });
  });
  app.put("/api/admin/sms/config", requireFirebaseAuth, requireAdminAuth, (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const body = req.body || {};
    if (body.provider === "africastalking" || body.provider === "twilio" || body.provider === "none") {
      smsConfigStore.provider = body.provider;
    }
    if (typeof body.atUsername === "string") smsConfigStore.atUsername = body.atUsername.trim().slice(0, 100);
    if (typeof body.atApiKey === "string" && body.atApiKey.trim()) {
      smsConfigStore.atApiKey = body.atApiKey.trim().slice(0, 260);
    }
    if (typeof body.atSenderId === "string") smsConfigStore.atSenderId = body.atSenderId.trim().slice(0, 32);
    if (typeof body.twilioAccountSid === "string") smsConfigStore.twilioAccountSid = body.twilioAccountSid.trim().slice(0, 100);
    if (typeof body.twilioAuthToken === "string" && body.twilioAuthToken.trim()) {
      smsConfigStore.twilioAuthToken = body.twilioAuthToken.trim().slice(0, 260);
    }
    if (typeof body.twilioFromNumber === "string") smsConfigStore.twilioFromNumber = body.twilioFromNumber.trim().slice(0, 32);
    if (typeof body.autoSmsEnabled === "boolean") smsConfigStore.autoSmsEnabled = body.autoSmsEnabled;
    if (typeof body.smsOnDeposit === "boolean") smsConfigStore.smsOnDeposit = body.smsOnDeposit;
    if (typeof body.smsOnWithdraw === "boolean") smsConfigStore.smsOnWithdraw = body.smsOnWithdraw;
    if (typeof body.smsOnAdminWithdraw === "boolean") smsConfigStore.smsOnAdminWithdraw = body.smsOnAdminWithdraw;
    if (typeof body.smsOnWelcome === "boolean") smsConfigStore.smsOnWelcome = body.smsOnWelcome;
    if (typeof body.alertPhone === "string") smsConfigStore.alertPhone = body.alertPhone.trim().slice(0, 24);
    persistSmsConfigSync(false);
    res.json({ ok: true, config: getPublicSmsConfig() });
  });
  app.post("/api/admin/sms/send", requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const toRaw = String(req.body?.to || "").trim();
    const message = String(req.body?.message || "").trim().slice(0, 480);
    if (!toRaw || !message) {
      res.status(400).json({ ok: false, error: "Recipient phone number and message are required." });
      return;
    }
    const result = await sendConfiguredSms(toRaw, message);
    if (!result.ok) {
      res.status(result.provider ? 502 : 503).json(result);
      return;
    }
    res.json(result);
  });
  app.get("/api/paystack/verify/:reference", requireFirebaseAuth, async (req, res) => {
    const authUser = req.authUser;
    const ref = String(req.params.reference || "").trim().slice(0, 120);
    if (!ref || !/^[a-zA-Z0-9._-]+$/.test(ref)) {
      res.status(400).json({ ok: false, error: "Invalid payment reference." });
      return;
    }
    const existing = paymentLedger.get(ref);
    if (existing && existing.uid !== authUser.uid) {
      res.status(403).json({ ok: false, error: "Payment reference does not belong to this account." });
      return;
    }
    if (existing && existing.status === "completed") {
      finalizePaymentLedgerEntry(existing);
      res.json({
        ok: true,
        status: "completed",
        reference: existing.reference,
        receiptNumber: existing.receiptNumber || existing.reference,
        amount: existing.amount,
        currency: existing.currency || "KES",
        wallet: playersWalletStore.get(authUser.uid) || null
      });
      return;
    }
    const psCfg = getGatewayRuntimeConfig("paystack");
    const secret = psCfg.secretKey || psCfg.apiKey;
    if (!secret) {
      res.status(503).json({ ok: false, error: "Paystack verification is not configured." });
      return;
    }
    try {
      const verifyRes = await fetch(
        `${psCfg.baseUrl}/transaction/verify/${encodeURIComponent(ref)}`,
        { headers: { Authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(1e4) }
      );
      const j = await verifyRes.json().catch(() => ({}));
      if (!verifyRes.ok || !j.status || !j.data) {
        res.status(404).json({ ok: false, status: "pending", error: j.message || "Transaction not verified yet." });
        return;
      }
      const metaUid = String(j.data.metadata?.uid || "").trim();
      if (!existing && metaUid !== authUser.uid) {
        res.status(403).json({ ok: false, error: "This payment is not linked to your SwariBet account." });
        return;
      }
      const psStatus = String(j.data.status || "").toLowerCase();
      const paidMajor = typeof j.data.amount === "number" && Number.isFinite(j.data.amount) ? Number((j.data.amount / 100).toFixed(2)) : existing?.amount || 0;
      const currency = String(j.data.currency || existing?.currency || "KES").toUpperCase();
      if (psStatus === "success" && paidMajor > 0) {
        const entry = existing || {
          reference: ref,
          uid: authUser.uid,
          provider: "paystack",
          type: "deposit",
          flow: "paystack-charge",
          amount: paidMajor,
          phone: String(j.data.metadata?.phone || ""),
          currency,
          countryCode: String(j.data.metadata?.countryCode || "KE"),
          status: "pending",
          resultDesc: "Paystack verified transaction.",
          updatedAt: Date.now()
        };
        if (Math.abs(paidMajor - entry.amount) >= 0.01) {
          res.status(400).json({ ok: false, status: "failed", error: "Paid amount did not match deposit request." });
          return;
        }
        entry.status = "completed";
        entry.receiptNumber = String(j.data.reference || j.data.id || ref);
        entry.resultDesc = j.data.gateway_response || "Paystack payment verified and credited.";
        entry.updatedAt = Date.now();
        finalizePaymentLedgerEntry(entry);
        res.json({
          ok: true,
          status: "completed",
          reference: entry.reference,
          receiptNumber: entry.receiptNumber,
          amount: entry.amount,
          currency: entry.currency || currency,
          wallet: playersWalletStore.get(authUser.uid) || null
        });
        return;
      }
      if (psStatus === "failed" || psStatus === "abandoned" || psStatus === "reversed") {
        if (existing) {
          existing.status = "failed";
          existing.resultDesc = j.data.gateway_response || `Paystack payment ${psStatus}.`;
          existing.updatedAt = Date.now();
          finalizePaymentLedgerEntry(existing);
        }
        res.json({
          ok: true,
          status: "failed",
          resultDesc: j.data.gateway_response || `Paystack payment ${psStatus}.`
        });
        return;
      }
      res.json({ ok: true, status: "pending", resultDesc: j.data.gateway_response || "Awaiting Paystack confirmation." });
    } catch {
      res.status(502).json({ ok: false, status: "pending", error: "Could not reach Paystack to verify right now." });
    }
  });
  app.get("/api/sportsbook/matches", async (req, res) => {
    try {
      const sportFilter = String(req.query.sport || "all").toLowerCase().slice(0, 32);
      const { matches: all, footballProvider } = await getLiveSportsbookMatches();
      const now = Date.now();
      const freshAll = all.filter((m) => isFreshSportsbookMatch(m, now));
      const filtered = sportFilter === "all" ? freshAll : freshAll.filter((m) => m.sport === sportFilter);
      res.json({
        ok: true,
        updatedAt: new Date(now).toISOString(),
        serverTimeMs: now,
        eatNowLabel: `${formatNairobiDateTime(now)} EAT`,
        source: "live-api",
        footballProvider,
        count: filtered.length,
        matches: filtered
      });
    } catch {
      res.status(500).json({ ok: false, error: "Failed to load live sportsbook feed" });
    }
  });
  app.get("/api/sportsbook/football/hub", async (_req, res) => {
    try {
      const feed = await getLiveSportsbookMatches();
      const now = Date.now();
      const footballOpen = feed.matches.filter(
        (m) => m.sport === "football" && isFreshSportsbookMatch(m, now)
      );
      const leagueCounts = /* @__PURE__ */ new Map();
      for (const m of footballOpen) {
        const key = `${m.league || "Football"}`;
        const prev = leagueCounts.get(key);
        if (prev) {
          prev.count += 1;
        } else {
          leagueCounts.set(key, {
            name: key,
            country: m.country || "World",
            logo: m.leagueLogo,
            count: 1
          });
        }
      }
      const topLeagues = Array.from(leagueCounts.values()).sort((a, b) => b.count - a.count).slice(0, 16).map((l) => ({ name: l.name, country: l.country, logo: l.logo, path: "" }));
      res.json({
        ok: true,
        topCompetitions: topLeagues,
        topLeagues,
        topScorers: [],
        recentResults: feed.finishedMatches || [],
        counts: {
          live: footballOpen.filter((m) => m.isLive).length,
          scheduled: footballOpen.filter((m) => !m.isLive).length,
          finished: (feed.finishedMatches || []).length
        }
      });
    } catch {
      res.status(500).json({ ok: false, error: "Failed to load football hub" });
    }
  });
  app.get("/api/sportsbook/standings", async (_req, res) => {
    res.status(410).json({ ok: false, error: "SportScore standings feed has been removed." });
  });
  app.get("/api/sportsbook/match-details", async (_req, res) => {
    res.status(410).json({ ok: false, error: "SportScore match details feed has been removed." });
  });
  app.get("/manifest.webmanifest", async (req, res) => {
    res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    await syncSiteConfigFromFirestore().catch(() => {
    });
    const syncedName = siteConfig.siteName || "SwariBet";
    const syncedVersion = siteConfig.updatedAtIso ? Date.parse(siteConfig.updatedAtIso) || Date.now() : Date.now();
    const syncedIcons = [
      {
        src: `/favicon-48x48.png?v=${syncedVersion}`,
        sizes: "48x48",
        type: "image/png",
        purpose: "any"
      },
      {
        src: `/favicon-96x96.png?v=${syncedVersion}`,
        sizes: "96x96",
        type: "image/png",
        purpose: "any"
      },
      {
        src: `/favicon-144x144.png?v=${syncedVersion}`,
        sizes: "144x144",
        type: "image/png",
        purpose: "any"
      },
      {
        src: `/favicon-192x192.png?v=${syncedVersion}`,
        sizes: "192x192",
        type: "image/png",
        purpose: "any"
      },
      {
        src: `/logo-512x512.png?v=${syncedVersion}`,
        sizes: "512x512",
        type: "image/png",
        purpose: "any"
      },
      {
        src: `/logo-512x512.png?v=${syncedVersion}`,
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable"
      },
      {
        src: `/api/app-badge.png?size=96&v=${syncedVersion}`,
        sizes: "96x96",
        type: "image/png",
        purpose: "monochrome"
      }
    ];
    res.json({
      id: "/",
      name: `${syncedName} \u2014 Sports Betting & Casino`,
      short_name: syncedName.slice(0, 12) || "SwariBet",
      description: `${syncedName} \u2014 Kenya's fast sportsbook, live in-play betting, Mega Jackpots, and Aviator crash casino with instant M-Pesa payouts.`,
      theme_color: "#0B111B",
      background_color: "#0B111B",
      display: "standalone",
      orientation: "portrait-primary",
      categories: ["sports", "games", "entertainment"],
      start_url: "/",
      scope: "/",
      icons: syncedIcons
    });
  });
  app.get("/firebase-messaging-sw.js", (_req, res) => {
    const swPath = path8.resolve(__dirname3, "public", "firebase-messaging-sw.js");
    if (!fs8.existsSync(swPath)) {
      res.status(404).type("text/plain").send("Service worker not found");
      return;
    }
    res.setHeader("Content-Type", "application/javascript; charset=utf-8");
    res.setHeader("Service-Worker-Allowed", "/");
    res.setHeader("Cache-Control", "no-store, max-age=0, must-revalidate");
    res.sendFile(swPath);
  });
  app.use(
    "/images/ai",
    express.static(path8.resolve(__dirname3, "public/images/ai"), {
      maxAge: "365d",
      immutable: true,
      etag: true
    })
  );
  app.use(
    "/src/assets/images",
    express.static(path8.resolve(__dirname3, "public/images/ai"), {
      maxAge: "365d",
      immutable: true,
      etag: true
    })
  );
  app.use(
    "/src/assets/images",
    express.static(path8.resolve(__dirname3, "src/assets/images"), {
      maxAge: "365d",
      immutable: true,
      etag: true
    })
  );
  app.use(express.static(path8.resolve(__dirname3, "public"), { index: false }));
  function escapeHtmlAttr(input) {
    return input.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  function resolveOriginUrl(req) {
    const proto = String(req.headers["x-forwarded-proto"] || req.protocol || "https").split(",")[0].trim();
    const host = String(req.headers["x-forwarded-host"] || req.get("host") || "localhost:3000").split(",")[0].trim();
    return `${proto}://${host}`;
  }
  function resolveHostLabel(req) {
    const host = String(req.headers["x-forwarded-host"] || req.get("host") || "swaribet.shop").split(",")[0].trim();
    return host || "swaribet.shop";
  }
  function absolutizeAssetUrl(origin, maybeRel) {
    if (!maybeRel) return `${origin}/src/assets/images/game_aviator_plane_1797438525048.jpg`;
    if (/^https?:\/\//i.test(maybeRel)) return maybeRel;
    return `${origin}${maybeRel.startsWith("/") ? "" : "/"}${maybeRel}`;
  }
  function appendAssetVersion(url, version) {
    const clean = String(url || "").trim();
    if (!clean || clean.startsWith("data:") || clean.startsWith("blob:")) return clean;
    const ver = String(version || "").replace(/[^a-zA-Z0-9_-]/g, "");
    if (!ver) return clean;
    try {
      const parsed = new URL(clean);
      parsed.searchParams.set("v", ver);
      return parsed.toString();
    } catch {
      return `${clean}${clean.includes("?") ? "&" : "?"}v=${encodeURIComponent(ver)}`;
    }
  }
  function cleanSvgText(input, maxLen = 80) {
    const asciiSafe = String(input || "").replace(/[\u{10000}-\u{10FFFF}]/gu, "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, maxLen);
    return escapeHtmlAttr(asciiSafe);
  }
  function wrapSvgLines(input, maxChars = 34, maxLines = 2) {
    const clean = String(input || "").replace(/[\u{10000}-\u{10FFFF}]/gu, "").replace(/\s+/g, " ").trim();
    if (!clean) return [];
    const words = clean.split(" ");
    const lines = [];
    let current = "";
    for (const w of words) {
      const candidate = current ? `${current} ${w}` : w;
      if (candidate.length <= maxChars) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = w.slice(0, maxChars);
        if (lines.length >= maxLines) break;
      }
    }
    if (current && lines.length < maxLines) {
      lines.push(current);
    }
    return lines.slice(0, maxLines).map((l) => escapeHtmlAttr(l));
  }
  function isSafeRemoteImageUrl(rawUrl) {
    try {
      const u = new URL(rawUrl);
      if (u.protocol !== "https:" && u.protocol !== "http:") return false;
      const host = u.hostname.toLowerCase();
      if (host === "localhost" || host === "127.0.0.1" || host === "0.0.0.0" || host === "::1" || host.endsWith(".local") || /^10\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host) || /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }
  async function loadOgImageBuffer(sourceUrl) {
    const clean = String(sourceUrl || "").trim();
    if (!clean) return null;
    const cached = ogAssetCache.get(clean);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.buffer;
    }
    let result = null;
    try {
      let rawBuf = null;
      if (clean.startsWith("data:image/")) {
        const commaIdx = clean.indexOf(",");
        if (commaIdx > 0) {
          const header = clean.slice(0, commaIdx);
          const payload = clean.slice(commaIdx + 1);
          rawBuf = header.includes(";base64") ? Buffer.from(payload, "base64") : Buffer.from(decodeURIComponent(payload), "utf8");
        }
      } else if (clean.startsWith("/") && !clean.includes("..")) {
        const rel = clean.replace(/^\/+/, "");
        const candidates = [
          path8.resolve(__dirname3, rel),
          path8.resolve(__dirname3, "dist", rel),
          path8.resolve(__dirname3, "public", rel)
        ];
        for (const candidate of candidates) {
          if (fs8.existsSync(candidate) && fs8.statSync(candidate).isFile()) {
            rawBuf = fs8.readFileSync(candidate);
            break;
          }
        }
      } else if (isSafeRemoteImageUrl(clean)) {
        const res = await fetch(clean, {
          cache: "no-store",
          headers: { Accept: "image/*" },
          signal: AbortSignal.timeout(4500)
        });
        if (res.ok) {
          const contentLen = Number(res.headers.get("content-length") || 0);
          if (!contentLen || contentLen <= 5 * 1024 * 1024) {
            const ab = await res.arrayBuffer();
            if (ab.byteLength > 0 && ab.byteLength <= 5 * 1024 * 1024) {
              rawBuf = Buffer.from(ab);
            }
          }
        }
      }
      if (rawBuf) {
        result = await sharp(rawBuf).rotate().png().toBuffer();
      }
    } catch {
      result = null;
    }
    if (ogAssetCache.size > 60) {
      const oldestKey = ogAssetCache.keys().next().value;
      if (oldestKey) ogAssetCache.delete(oldestKey);
    }
    ogAssetCache.set(clean, { expiresAt: Date.now() + 3e4, buffer: result });
    return result;
  }
  async function loadRoundedBrandBadge() {
    const iconCandidate = siteConfig.appLogoUrl || siteConfig.logoUrl || siteConfig.faviconUrl || DEFAULT_SERVER_LOGO_URL;
    if (!iconCandidate) return null;
    const buf = await loadOgImageBuffer(iconCandidate);
    if (!buf) return null;
    try {
      const mask = Buffer.from(
        `<svg width="56" height="56"><rect x="0" y="0" width="56" height="56" rx="13" ry="13" fill="#ffffff"/></svg>`
      );
      return await sharp(buf).resize(56, 56, { fit: "cover", position: "centre" }).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
    } catch {
      return null;
    }
  }
  function resolveCasinoGameForShare(slugOrId) {
    const clean = slugOrId.toLowerCase().trim();
    if (!clean) return null;
    return CASINO_GAMES.find(
      (g) => g.slug.toLowerCase() === clean || g.id.toLowerCase() === clean || g.playPath.toLowerCase().endsWith(`/${clean}`)
    ) || null;
  }
  function buildWatermarkOverlaySvg(params) {
    const safeBrand = cleanSvgText(params.siteName || "SwariBet", 24) || "SwariBet";
    const safeHost = cleanSvgText(params.hostLabel || "swaribet.shop", 42) || "swaribet.shop";
    const safeBadge = cleanSvgText(params.badgeLabel || "SPORTS & CASINO", 28);
    const accent = params.accentColor || "#10B981";
    const wmText = `${safeBrand.toUpperCase()}  \u2022  ${safeHost}`;
    const pillWidth = Math.min(440, 130 + Math.max(safeBrand.length, safeHost.length) * 11);
    const textOffsetX = params.hasBrandLogo ? 124 : 114;
    return `
      <g opacity="0.085" transform="rotate(-20 600 315)">
        <text x="-80" y="130" fill="#FFFFFF" font-size="34" font-weight="800" font-family="DejaVu Sans, Arial, sans-serif" letter-spacing="4">${wmText}    ${wmText}</text>
        <text x="80" y="320" fill="#FFFFFF" font-size="34" font-weight="800" font-family="DejaVu Sans, Arial, sans-serif" letter-spacing="4">${wmText}    ${wmText}</text>
        <text x="-40" y="510" fill="#FFFFFF" font-size="34" font-weight="800" font-family="DejaVu Sans, Arial, sans-serif" letter-spacing="4">${wmText}    ${wmText}</text>
      </g>
      <rect x="40" y="32" width="${pillWidth}" height="76" rx="18" fill="#070D17" fill-opacity="0.82" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="1.5" />
      ${params.hasBrandLogo ? `<rect x="52" y="42" width="56" height="56" rx="13" fill="#0F172A" />` : `<rect x="52" y="42" width="50" height="56" rx="13" fill="${accent}" /><text x="77" y="80" text-anchor="middle" fill="#06120E" font-size="30" font-weight="900" font-family="DejaVu Sans, Arial, sans-serif">${safeBrand.charAt(0).toUpperCase()}</text>`}
      <text x="${textOffsetX}" y="66" fill="#FFFFFF" font-size="25" font-weight="800" font-family="DejaVu Sans, Arial, sans-serif">${safeBrand}</text>
      <circle cx="${textOffsetX + 6}" cy="87" r="4.5" fill="${accent}" />
      <text x="${textOffsetX + 18}" y="92" fill="#CBD5E1" font-size="16" font-weight="600" font-family="DejaVu Sans Mono, DejaVu Sans, Arial, sans-serif">${safeHost}</text>
      <rect x="860" y="40" width="300" height="44" rx="22" fill="${accent}" fill-opacity="0.92" />
      <text x="1010" y="68" text-anchor="middle" fill="#04130D" font-size="17" font-weight="900" font-family="DejaVu Sans, Arial, sans-serif" letter-spacing="1.2">${safeBadge}</text>
      <rect x="850" y="566" width="310" height="36" rx="10" fill="#070D17" fill-opacity="0.78" stroke="#FFFFFF" stroke-opacity="0.18" />
      <text x="1005" y="590" text-anchor="middle" fill="#E2E8F0" font-size="16" font-weight="700" font-family="DejaVu Sans Mono, DejaVu Sans, Arial, sans-serif">https://${safeHost}</text>
    `;
  }
  async function renderPhotoBannerOg(params) {
    const [bgBuf, badgeLogoBuf] = await Promise.all([
      loadOgImageBuffer(params.bgImageUrl),
      loadRoundedBrandBadge()
    ]);
    const accent = params.accentColor || "#10B981";
    const titleLines = wrapSvgLines(params.title, 34, 2);
    const subLines = wrapSvgLines(params.subtitle, 58, 2);
    const titleSvg = titleLines.map(
      (line, i) => `<text x="46" y="${438 + i * 54}" fill="#FFFFFF" font-size="44" font-weight="900" font-family="DejaVu Sans, Arial, sans-serif">${line}</text>`
    ).join("");
    const subStartY = titleLines.length > 1 ? 536 : 494;
    const subSvg = subLines.map(
      (line, i) => `<text x="46" y="${subStartY + i * 28}" fill="#E2E8F0" font-size="22" font-weight="500" font-family="DejaVu Sans, Arial, sans-serif">${line}</text>`
    ).join("");
    const ctaText = cleanSvgText(params.ctaLabel || "Open & Play Now", 24);
    const watermark = buildWatermarkOverlaySvg({
      siteName: params.siteName,
      hostLabel: params.hostLabel,
      badgeLabel: params.badgeLabel,
      hasBrandLogo: Boolean(badgeLogoBuf),
      accentColor: accent
    });
    const overlaySvg = Buffer.from(`
      <svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="scrim" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#060B14" stop-opacity="0.38" />
            <stop offset="48%" stop-color="#060B14" stop-opacity="0.22" />
            <stop offset="78%" stop-color="#060B14" stop-opacity="0.82" />
            <stop offset="100%" stop-color="#060B14" stop-opacity="0.96" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="1200" height="630" fill="url(#scrim)" />
        ${params.centerLogoBackdrop ? `<rect x="820" y="160" width="300" height="300" rx="44" fill="#0F172A" fill-opacity="0.85" stroke="${accent}" stroke-opacity="0.5" stroke-width="2" />` : ""}
        ${titleSvg}
        ${subSvg}
        <rect x="46" y="560" width="250" height="44" rx="12" fill="${accent}" />
        <text x="171" y="588" text-anchor="middle" fill="#04130D" font-size="18" font-weight="900" font-family="DejaVu Sans, Arial, sans-serif">${ctaText}</text>
        ${watermark}
      </svg>
    `);
    const layers = [];
    let base;
    if (bgBuf && !params.centerLogoBackdrop) {
      base = sharp(bgBuf).resize(1200, 630, { fit: "cover", position: "centre" });
    } else {
      base = sharp({
        create: {
          width: 1200,
          height: 630,
          channels: 3,
          background: { r: 10, g: 16, b: 27 }
        }
      });
    }
    layers.push({ input: overlaySvg, top: 0, left: 0 });
    if (params.centerLogoBackdrop && bgBuf) {
      const showcase = await sharp(bgBuf).resize(240, 240, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
      layers.push({ input: showcase, top: 190, left: 850 });
    }
    if (badgeLogoBuf) {
      layers.push({ input: badgeLogoBuf, top: 42, left: 52 });
    }
    return await base.composite(layers).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
  }
  async function renderSlipOg(params) {
    const badgeLogoBuf = await loadRoundedBrandBadge();
    const totalOdds = params.slip.selections.reduce((acc, s) => acc * (s.odds || 1), 1);
    const potentialWin = Math.round(params.slip.stake * totalOdds);
    const watermark = buildWatermarkOverlaySvg({
      siteName: params.siteName,
      hostLabel: params.hostLabel,
      badgeLabel: `SLIP \u2022 ${params.slip.code}`,
      hasBrandLogo: Boolean(badgeLogoBuf),
      accentColor: "#10B981"
    });
    const visibleLegs = params.slip.selections.slice(0, 4);
    const legRowsSvg = visibleLegs.map((leg, idx) => {
      const y = 148 + idx * 82;
      const matchText = cleanSvgText(leg.matchLabel, 42);
      const pickText = cleanSvgText(`${leg.marketLabel} \u2022 ${leg.pickLabel}`, 44);
      const oddsText = Number(leg.odds || 1).toFixed(2);
      return `
          <rect x="44" y="${y}" width="720" height="70" rx="14" fill="#131D2E" stroke="#1E293B" stroke-width="1.5" />
          <text x="66" y="${y + 29}" fill="#FFFFFF" font-size="20" font-weight="800" font-family="DejaVu Sans, Arial, sans-serif">${matchText}</text>
          <text x="66" y="${y + 54}" fill="#94A3B8" font-size="16" font-weight="600" font-family="DejaVu Sans, Arial, sans-serif">${pickText}</text>
          <rect x="646" y="${y + 15}" width="98" height="40" rx="10" fill="#10B981" fill-opacity="0.18" stroke="#10B981" stroke-opacity="0.6" />
          <text x="695" y="${y + 42}" text-anchor="middle" fill="#34D399" font-size="20" font-weight="900" font-family="DejaVu Sans Mono, Arial, sans-serif">${oddsText}</text>
        `;
    }).join("");
    const extraCount = Math.max(0, params.slip.selections.length - 4);
    const svg = Buffer.from(`
      <svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="glow" cx="85%" cy="35%" r="60%">
            <stop offset="0%" stop-color="#10B981" stop-opacity="0.22" />
            <stop offset="100%" stop-color="#0B111B" stop-opacity="0" />
          </radialGradient>
        </defs>
        <rect x="0" y="0" width="1200" height="630" fill="#0B111B" />
        <rect x="0" y="0" width="1200" height="630" fill="url(#glow)" />
        ${legRowsSvg}
        ${extraCount > 0 ? `<text x="52" y="505" fill="#94A3B8" font-size="18" font-weight="700" font-family="DejaVu Sans, Arial, sans-serif">+ ${extraCount} more selection${extraCount === 1 ? "" : "s"} inside this bet slip</text>` : ""}
        <rect x="794" y="148" width="366" height="328" rx="22" fill="#111A29" stroke="#10B981" stroke-opacity="0.45" stroke-width="2" />
        <text x="826" y="198" fill="#94A3B8" font-size="17" font-weight="700" font-family="DejaVu Sans, Arial, sans-serif">MULTI-BET SUMMARY (${params.slip.selections.length} LEGS)</text>
        <text x="826" y="256" fill="#34D399" font-size="52" font-weight="900" font-family="DejaVu Sans Mono, Arial, sans-serif">${totalOdds.toFixed(2)}x</text>
        <text x="826" y="290" fill="#CBD5E1" font-size="16" font-weight="600" font-family="DejaVu Sans, Arial, sans-serif">Total Combined Odds</text>
        <line x1="826" y1="316" x2="1128" y2="316" stroke="#1E293B" stroke-width="2" />
        <text x="826" y="354" fill="#94A3B8" font-size="17" font-weight="600" font-family="DejaVu Sans, Arial, sans-serif">Stake: <tspan fill="#FFFFFF" font-weight="800">KES ${params.slip.stake.toLocaleString()}</tspan></text>
        <text x="826" y="392" fill="#94A3B8" font-size="17" font-weight="600" font-family="DejaVu Sans, Arial, sans-serif">Est. Win: <tspan fill="#FBBF24" font-weight="900">KES ${potentialWin.toLocaleString()}</tspan></text>
        <rect x="826" y="416" width="302" height="44" rx="12" fill="#10B981" />
        <text x="977" y="444" text-anchor="middle" fill="#04130D" font-size="18" font-weight="900" font-family="DejaVu Sans, Arial, sans-serif">Tap Link to Load &amp; Place Bet</text>
        ${watermark}
      </svg>
    `);
    const layers = [{ input: svg, top: 0, left: 0 }];
    if (badgeLogoBuf) {
      layers.push({ input: badgeLogoBuf, top: 42, left: 52 });
    }
    return await sharp({
      create: { width: 1200, height: 630, channels: 3, background: { r: 11, g: 17, b: 27 } }
    }).composite(layers).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
  }
  async function renderMatchOg(params) {
    const badgeLogoBuf = await loadRoundedBrandBadge();
    const m = params.match;
    const isLive = Boolean(m?.isLive);
    const home = cleanSvgText(m?.homeTeam || "Home Team", 26);
    const away = cleanSvgText(m?.awayTeam || "Away Team", 26);
    const league = cleanSvgText(`${m?.country ? `${m.country} \u2022 ` : ""}${m?.league || "Matchday"}`, 48);
    const statusLabel = cleanSvgText(
      isLive ? `LIVE ${m?.liveMinute || ""} \u2022 SCORE ${m?.homeScore ?? 0}:${m?.awayScore ?? 0}` : `KICKOFF ${m?.startTimeLabel || m?.kickoff || "TODAY"}`,
      36
    );
    const odds1x2 = Array.isArray(m?.markets?.["1X2"]) ? m.markets["1X2"] : [];
    const o1 = odds1x2[0]?.odds ? Number(odds1x2[0].odds).toFixed(2) : "2.10";
    const ox = odds1x2[1]?.odds ? Number(odds1x2[1].odds).toFixed(2) : "3.30";
    const o2 = odds1x2[2]?.odds ? Number(odds1x2[2].odds).toFixed(2) : "3.40";
    const watermark = buildWatermarkOverlaySvg({
      siteName: params.siteName,
      hostLabel: params.hostLabel,
      badgeLabel: isLive ? "LIVE IN-PLAY" : "MATCH ODDS",
      hasBrandLogo: Boolean(badgeLogoBuf),
      accentColor: isLive ? "#EF4444" : "#10B981"
    });
    const svg = Buffer.from(`
      <svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="pitch" cx="50%" cy="45%" r="65%">
            <stop offset="0%" stop-color="#10B981" stop-opacity="0.18" />
            <stop offset="100%" stop-color="#0B111B" stop-opacity="0" />
          </radialGradient>
        </defs>
        <rect x="0" y="0" width="1200" height="630" fill="#0B111B" />
        <rect x="0" y="0" width="1200" height="630" fill="url(#pitch)" />
        <rect x="44" y="142" width="1112" height="390" rx="26" fill="#111A2A" stroke="#1E293B" stroke-width="2" />
        <text x="600" y="192" text-anchor="middle" fill="#94A3B8" font-size="20" font-weight="700" font-family="DejaVu Sans, Arial, sans-serif">${league}</text>
        <rect x="430" y="212" width="340" height="36" rx="18" fill="${isLive ? "#EF4444" : "#10B981"}" fill-opacity="0.18" />
        <text x="600" y="236" text-anchor="middle" fill="${isLive ? "#FCA5A5" : "#6EE7B7"}" font-size="16" font-weight="800" font-family="DejaVu Sans, Arial, sans-serif">${statusLabel}</text>
        <text x="340" y="328" text-anchor="middle" fill="#FFFFFF" font-size="38" font-weight="900" font-family="DejaVu Sans, Arial, sans-serif">${home}</text>
        <text x="600" y="330" text-anchor="middle" fill="${isLive ? "#FBBF24" : "#64748B"}" font-size="36" font-weight="900" font-family="DejaVu Sans Mono, Arial, sans-serif">${isLive ? `${m?.homeScore ?? 0} : ${m?.awayScore ?? 0}` : "VS"}</text>
        <text x="860" y="328" text-anchor="middle" fill="#FFFFFF" font-size="38" font-weight="900" font-family="DejaVu Sans, Arial, sans-serif">${away}</text>
        <rect x="140" y="402" width="280" height="84" rx="16" fill="#172336" stroke="#334155" />
        <text x="280" y="434" text-anchor="middle" fill="#94A3B8" font-size="16" font-weight="700" font-family="DejaVu Sans, Arial, sans-serif">HOME (1)</text>
        <text x="280" y="470" text-anchor="middle" fill="#34D399" font-size="30" font-weight="900" font-family="DejaVu Sans Mono, Arial, sans-serif">${o1}</text>
        <rect x="460" y="402" width="280" height="84" rx="16" fill="#172336" stroke="#334155" />
        <text x="600" y="434" text-anchor="middle" fill="#94A3B8" font-size="16" font-weight="700" font-family="DejaVu Sans, Arial, sans-serif">DRAW (X)</text>
        <text x="600" y="470" text-anchor="middle" fill="#34D399" font-size="30" font-weight="900" font-family="DejaVu Sans Mono, Arial, sans-serif">${ox}</text>
        <rect x="780" y="402" width="280" height="84" rx="16" fill="#172336" stroke="#334155" />
        <text x="920" y="434" text-anchor="middle" fill="#94A3B8" font-size="16" font-weight="700" font-family="DejaVu Sans, Arial, sans-serif">AWAY (2)</text>
        <text x="920" y="470" text-anchor="middle" fill="#34D399" font-size="30" font-weight="900" font-family="DejaVu Sans Mono, Arial, sans-serif">${o2}</text>
        ${watermark}
      </svg>
    `);
    const layers = [{ input: svg, top: 0, left: 0 }];
    if (badgeLogoBuf) {
      layers.push({ input: badgeLogoBuf, top: 42, left: 52 });
    }
    return await sharp({
      create: { width: 1200, height: 630, channels: 3, background: { r: 11, g: 17, b: 27 } }
    }).composite(layers).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
  }
  function pickHomeHeroVisual() {
    const activeSlideImg = siteConfig.slides.find(
      (s) => s.active && s.imageUrl && inferMediaType(s.imageUrl, s.mediaType) === "image"
    )?.imageUrl;
    if (activeSlideImg) return { url: activeSlideImg, centerLogoBackdrop: false };
    const activeAdvertImg = siteConfig.adverts.find(
      (a) => a.active && a.imageUrl && inferMediaType(a.imageUrl, a.mediaType) === "image"
    )?.imageUrl;
    if (activeAdvertImg) return { url: activeAdvertImg, centerLogoBackdrop: false };
    if (siteConfig.megaJackpotBgUrl && siteConfig.megaJackpotBgType !== "video") {
      return { url: siteConfig.megaJackpotBgUrl, centerLogoBackdrop: false };
    }
    if (siteConfig.appLogoUrl || siteConfig.logoUrl) {
      return {
        url: siteConfig.appLogoUrl || siteConfig.logoUrl,
        centerLogoBackdrop: true
      };
    }
    return {
      url: DEFAULT_SERVER_LOGO_URL,
      centerLogoBackdrop: true
    };
  }
  app.get("/api/og-image.jpg", async (req, res) => {
    await syncSiteConfigFromFirestore().catch(() => {
    });
    const hostLabel = resolveHostLabel(req);
    const siteName = siteConfig.siteName || "SwariBet";
    const posterId = typeof req.query.poster === "string" ? req.query.poster.trim() : "";
    const slipCode = typeof req.query.slip === "string" ? req.query.slip.trim().toUpperCase() : "";
    const matchId = typeof req.query.match === "string" ? req.query.match.trim() : "";
    const gameSlug = typeof req.query.game === "string" ? req.query.game.trim() : "";
    const refCode = typeof req.query.ref === "string" ? req.query.ref.trim().toUpperCase() : "";
    const kind = typeof req.query.kind === "string" ? req.query.kind.trim().toLowerCase() : "home";
    try {
      let jpegBuffer = null;
      if (posterId) {
        const slide = siteConfig.slides.find((s) => s.id === posterId);
        const advert = siteConfig.adverts.find((a) => a.id === posterId);
        const flash = siteConfig.flashAdverts.find((f) => f.id === posterId);
        const found = slide || advert || flash;
        if (found) {
          const isImg = found.imageUrl && inferMediaType(found.imageUrl, found.mediaType) === "image";
          const fallbackHero = pickHomeHeroVisual();
          jpegBuffer = await renderPhotoBannerOg({
            bgImageUrl: isImg ? found.imageUrl : fallbackHero.url,
            centerLogoBackdrop: !isImg && fallbackHero.centerLogoBackdrop,
            siteName,
            hostLabel,
            badgeLabel: "badge" in found && found.badge || "kicker" in found && found.kicker || "PROMO POSTER",
            title: found.title,
            subtitle: "subtitle" in found && found.subtitle || "message" in found && found.message || `Tap to claim on ${siteName}`,
            ctaLabel: found.ctaLabel || "Open Promo",
            accentColor: "#F59E0B"
          });
        }
      }
      if (!jpegBuffer && slipCode) {
        let slip = sharedSlips.get(slipCode);
        if (!slip && /^SW[A-Z0-9]{4,8}$/.test(slipCode)) {
          const remoteSlip = await fetchFirestorePublicDoc(`sharedSlips/${slipCode}`).catch(() => null);
          if (remoteSlip && Array.isArray(remoteSlip.selections)) {
            slip = {
              code: slipCode,
              stake: Number(remoteSlip.stake) || 100,
              selections: remoteSlip.selections,
              createdAt: Date.now()
            };
            sharedSlips.set(slipCode, slip);
          }
        }
        if (slip && slip.selections.length > 0) {
          jpegBuffer = await renderSlipOg({ siteName, hostLabel, slip });
        }
      }
      if (!jpegBuffer && matchId) {
        let cached = cache.get("sportscore_all_matches_v4");
        if (!cached?.data?.matches?.length) {
          await getLiveSportsbookMatches().catch(() => {
          });
          cached = cache.get("sportscore_all_matches_v4");
        }
        const foundMatch = cached?.data?.matches?.find((m) => m.id === matchId);
        if (foundMatch) {
          jpegBuffer = await renderMatchOg({ siteName, hostLabel, match: foundMatch });
        }
      }
      if (!jpegBuffer && gameSlug) {
        const game = resolveCasinoGameForShare(gameSlug);
        const gameImg = game && siteConfig.casinoGameImages?.[game.id] || siteConfig.casinoGameImages?.[gameSlug] || game?.imageUrl || "/src/assets/images/game_aviator_plane_1797438525048.jpg";
        jpegBuffer = await renderPhotoBannerOg({
          bgImageUrl: gameImg,
          siteName,
          hostLabel,
          badgeLabel: game ? `${game.provider.toUpperCase()} \u2022 ${game.rtp}` : "CASINO GAME",
          title: game ? `${game.title} \u2014 Instant Play` : `${gameSlug.replace(/-/g, " ").toUpperCase()}`,
          subtitle: game?.tagline || `Play live multipliers & instant payouts on ${siteName}`,
          ctaLabel: `Play ${game?.title || "Now"}`,
          accentColor: "#10B981"
        });
      }
      if (!jpegBuffer && kind === "jackpot") {
        const jpBg = siteConfig.megaJackpotBgType === "image" && siteConfig.megaJackpotBgUrl || "/src/assets/images/casino_wolf_gold_1797534809009.jpg";
        jpegBuffer = await renderPhotoBannerOg({
          bgImageUrl: jpBg,
          siteName,
          hostLabel,
          badgeLabel: "MEGA JACKPOT",
          title: `Win Up to KES ${Number(siteConfig.megaJackpotPrize || 5e7).toLocaleString("en-KE")}`,
          subtitle: `Predict 13 Mega Jackpot or 9 Daily Jackpot games with instant M-Pesa payouts`,
          ctaLabel: "Play Jackpot",
          accentColor: "#F59E0B"
        });
      }
      if (!jpegBuffer && refCode) {
        const hero = pickHomeHeroVisual();
        jpegBuffer = await renderPhotoBannerOg({
          bgImageUrl: hero.url,
          centerLogoBackdrop: hero.centerLogoBackdrop,
          siteName,
          hostLabel,
          badgeLabel: `INVITE \u2022 ${refCode}`,
          title: `Claim KES 10 Referral Bonus`,
          subtitle: `Join ${siteName} today with invite code ${refCode} and get instant KES 10 each`,
          ctaLabel: "Claim KES 10 Bonus",
          accentColor: "#10B981"
        });
      }
      if (!jpegBuffer) {
        const hero = pickHomeHeroVisual();
        const isLive = kind === "live";
        const isVirtuals = kind === "virtuals";
        const isCasino = kind === "casino";
        const bgUrl = isVirtuals && siteConfig.virtualsBgType !== "video" && siteConfig.virtualsBgUrl ? siteConfig.virtualsBgUrl : isCasino && siteConfig.casinoBgType !== "video" && siteConfig.casinoBgUrl ? siteConfig.casinoBgUrl : hero.url;
        jpegBuffer = await renderPhotoBannerOg({
          bgImageUrl: bgUrl,
          centerLogoBackdrop: bgUrl === hero.url && hero.centerLogoBackdrop,
          siteName,
          hostLabel,
          badgeLabel: isLive ? "LIVE IN-PLAY ODDS" : isVirtuals ? "24/7 VIRTUALS" : isCasino ? "CRASH & CASINO" : "SPORTS & CASINO",
          title: `${siteName} \u2014 Sports, Live Odds & Aviator`,
          subtitle: `Fast M-PESA & global deposits, instant payouts, Mega Jackpots and live in-play betting`,
          ctaLabel: `Open ${hostLabel}`,
          accentColor: "#10B981"
        });
      }
      res.setHeader("Content-Type", "image/jpeg");
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Expires", "0");
      res.status(200).send(jpegBuffer);
    } catch {
      const fallback = await sharp({
        create: { width: 1200, height: 630, channels: 3, background: { r: 11, g: 17, b: 27 } }
      }).jpeg({ quality: 80 }).toBuffer();
      res.setHeader("Content-Type", "image/jpeg");
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
      res.status(200).send(fallback);
    }
  });
  async function injectDynamicMetaTags(html, req) {
    await syncSiteConfigFromFirestore(true).catch(() => {
    });
    const origin = resolveOriginUrl(req);
    const hostLabel = resolveHostLabel(req);
    const siteName = siteConfig.siteName || "SwariBet";
    const customFavicon = siteConfig.faviconUrl || siteConfig.appLogoUrl || siteConfig.logoUrl || "";
    const customAppleIcon = siteConfig.appLogoUrl || siteConfig.faviconUrl || siteConfig.logoUrl || "";
    const ogVersion = siteConfig.updatedAtIso ? Date.parse(siteConfig.updatedAtIso) || Date.now() : Date.now();
    let title = `${siteName} \u2014 Sports Betting Games, Live Odds & Aviator`;
    let description = `Play sports betting games, live football odds, Mega Jackpots, and Aviator crash casino on ${siteName} (Swari Bet). Fast deposits and instant M-Pesa payouts.`;
    let ogParams = `kind=home`;
    const posterId = typeof req.query.poster === "string" ? req.query.poster.trim() : "";
    const slipCode = typeof req.query.slip === "string" ? req.query.slip.trim().toUpperCase() : "";
    const refCode = typeof req.query.ref === "string" ? req.query.ref.trim().toUpperCase() : "";
    const reqPath = req.path || "/";
    if (posterId) {
      const slide = siteConfig.slides.find((s) => s.id === posterId);
      const advert = siteConfig.adverts.find((a) => a.id === posterId);
      const flash = siteConfig.flashAdverts.find((f) => f.id === posterId);
      const found = slide || advert || flash;
      if (found) {
        title = `${found.title} \u2014 ${siteName}`;
        description = "subtitle" in found && found.subtitle || "message" in found && found.message || description;
      }
      ogParams = `poster=${encodeURIComponent(posterId)}`;
    } else if (slipCode) {
      let slip = sharedSlips.get(slipCode);
      if (!slip && /^SW[A-Z0-9]{4,8}$/.test(slipCode)) {
        const remoteSlip = await fetchFirestorePublicDoc(`sharedSlips/${slipCode}`).catch(() => null);
        if (remoteSlip && Array.isArray(remoteSlip.selections)) {
          const loadedSlip = {
            code: slipCode,
            stake: Number(remoteSlip.stake) || 100,
            selections: remoteSlip.selections,
            createdAt: Date.now()
          };
          slip = loadedSlip;
          sharedSlips.set(slipCode, loadedSlip);
        }
      }
      if (slip && slip.selections.length > 0) {
        const totalOdds = slip.selections.reduce((acc, s) => acc * (s.odds || 1), 1).toFixed(2);
        const legPreview = slip.selections.slice(0, 2).map((s) => `${s.matchLabel} (${s.pickLabel})`).join(" \xB7 ");
        title = `${siteName} Shared Bet Slip ${slip.code} \u2014 ${slip.selections.length} Games @ ${totalOdds}x`;
        description = `Stake KES ${slip.stake.toLocaleString()} \xB7 Tap to load and place: ${legPreview}`;
      }
      ogParams = `slip=${encodeURIComponent(slipCode)}`;
    } else if (refCode) {
      title = `Claim KES 10 Bonus on ${siteName} (${hostLabel})`;
      description = `Join ${siteName} using invite code ${refCode} and earn KES 10 bonus each!`;
      ogParams = `ref=${encodeURIComponent(refCode)}`;
    } else if (reqPath.startsWith("/match/")) {
      const matchId = decodeURIComponent(reqPath.slice("/match/".length)).trim();
      try {
        let cached = cache.get("sportscore_all_matches_v4");
        if (!cached?.data?.matches?.length) {
          await getLiveSportsbookMatches().catch(() => {
          });
          cached = cache.get("sportscore_all_matches_v4");
        }
        const foundMatch = cached?.data?.matches?.find((m) => m.id === matchId);
        if (foundMatch) {
          title = `${foundMatch.homeTeam} vs ${foundMatch.awayTeam} \u2014 ${foundMatch.league} | ${siteName}`;
          description = `${foundMatch.isLive ? `LIVE ${foundMatch.liveMinute || ""}` : `Kickoff ${foundMatch.startTimeLabel || foundMatch.kickoff}`} \xB7 1X2 & +${foundMatch.marketCount} markets on ${siteName}`;
        }
      } catch {
      }
      ogParams = `match=${encodeURIComponent(matchId)}`;
    } else if (reqPath === "/aviator" || reqPath.startsWith("/casino/play/")) {
      const slug = reqPath === "/aviator" ? "aviator" : reqPath.split("/").filter(Boolean).pop() || "aviator";
      const game = resolveCasinoGameForShare(slug);
      const pretty = game?.title || slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
      title = `${pretty} \u2014 Play Instant Games on ${siteName}`;
      description = game?.tagline || `Play ${pretty} on ${siteName} with instant payouts and live multipliers.`;
      ogParams = `game=${encodeURIComponent(slug)}`;
    } else if (reqPath === "/jackpot" || reqPath === "/jackpots") {
      title = `${siteName} Mega Jackpot \u2014 Win Up to KES ${Number(siteConfig.megaJackpotPrize || 5e7).toLocaleString("en-KE")}`;
      description = `Predict all 13 weekend fixtures for KES ${Number(siteConfig.megaJackpotStake || 99).toLocaleString("en-KE")} or 9 Daily Jackpot games for KES ${Number(siteConfig.dailyJackpotStake || 50).toLocaleString("en-KE")} on ${siteName}.`;
      ogParams = `kind=jackpot`;
    } else if (reqPath === "/live") {
      title = `${siteName} Live Betting | Real-Time In-Play Odds`;
      description = `Bet live worldwide across Soccer, Ice Hockey, Basketball, Tennis, Handball, Table Tennis, eSoccer & Cricket on ${siteName}.`;
      ogParams = `kind=live`;
    } else if (reqPath === "/login") {
      title = `Login | ${siteName} Worldwide`;
      description = `Log in to your ${siteName} account to bet live, play Aviator, manage your wallet, and withdraw worldwide or via M-Pesa.`;
      ogParams = `kind=home`;
    } else if (reqPath === "/register") {
      title = `Sign Up | Join ${siteName} Worldwide`;
      description = `Create your free ${siteName} account for live sports betting, Aviator crash games, jackpots, and instant payouts.`;
      ogParams = `kind=home`;
    } else if (reqPath === "/virtual" || reqPath === "/virtuals") {
      title = `${siteName} Virtual Sports | Instant 24/7 Leagues`;
      description = `Play 24/7 Virtual Football & League matches with instant results on ${siteName}.`;
      ogParams = `kind=virtuals`;
    } else if (reqPath === "/casino") {
      title = `${siteName} Casino | Aviator, Crash, Slots & Tables`;
      description = `Play Aviator, JetX, Spaceman, Fruit Slots, Roulette & Blackjack on ${siteName} with instant payouts worldwide.`;
      ogParams = `kind=casino`;
    } else if (reqPath === "/sitemap" || reqPath === "/site-map") {
      title = `${siteName} Worldwide Sitemap | Sports, Casino & Global Hubs`;
      description = `Browse all ${siteName} links across www.swaribet.shop and swari.shop including live sports, leagues, worldwide countries, Aviator, and casino games.`;
      ogParams = `kind=home`;
    }
    const absImage = `${origin}/api/og-image.jpg?${ogParams}&v=${ogVersion}`;
    const cleanPath = reqPath.startsWith("/") ? reqPath : `/${reqPath}`;
    const absCanonical = `${origin}${cleanPath}`;
    const absUrl = `${origin}${req.originalUrl || "/"}`;
    const isAdminRoute = cleanPath === "/admin" || cleanPath.startsWith("/admin/");
    const robotsValue = isAdminRoute ? "noindex, nofollow" : "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1";
    const safeTitle = escapeHtmlAttr(title);
    const safeDesc = escapeHtmlAttr(description);
    const safeImg = escapeHtmlAttr(absImage);
    const safeSiteName = escapeHtmlAttr(siteName);
    const safeCanonical = escapeHtmlAttr(absCanonical);
    const safeUrl = escapeHtmlAttr(absUrl);
    const canonicalBrandLogoUrl = `${origin}${DEFAULT_SERVER_LOGO_URL}`;
    const rawSiteLogo = siteConfig.logoUrl || siteConfig.appLogoUrl || DEFAULT_SERVER_LOGO_URL;
    const orgLogoUrl = /^https?:\/\//i.test(rawSiteLogo) ? rawSiteLogo : `${origin}${rawSiteLogo.startsWith("/") ? rawSiteLogo : `/${rawSiteLogo}`}`;
    const safeOrgLogo = escapeHtmlAttr(canonicalBrandLogoUrl);
    const dynamicJsonLd = JSON.stringify({
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebSite",
          "@id": `${origin}/#website`,
          url: `${origin}/`,
          name: siteName,
          alternateName: ["Swari", "Swari Bet", `${siteName} Worldwide`, "www.swaribet.shop", "swari.shop", "swaribet.shop", hostLabel],
          description,
          inLanguage: "en",
          image: [
            canonicalBrandLogoUrl,
            orgLogoUrl,
            `${origin}/logo-512x512.png`,
            `${origin}/images/ai/swari_3d_football_live.jpg`,
            `${origin}/images/ai/swari_3d_spins_tournament.jpg`
          ],
          potentialAction: {
            "@type": "SearchAction",
            target: `${origin}/?q={search_term_string}`,
            "query-input": "required name=search_term_string"
          }
        },
        {
          "@type": "Organization",
          "@id": `${origin}/#organization`,
          name: siteName,
          alternateName: ["Swari", "Swari Bet", "www.swaribet.shop", "swari.shop"],
          url: `${origin}/`,
          sameAs: [
            "https://www.swaribet.shop/",
            "https://swari.shop/",
            "https://swaribet.shop/"
          ],
          logo: {
            "@type": "ImageObject",
            url: orgLogoUrl,
            width: 1280,
            height: 800
          },
          image: [
            orgLogoUrl,
            `${origin}/logo-512x512.png`,
            `${origin}/images/ai/swari_3d_football_live.jpg`,
            `${origin}/images/ai/swari_3d_spins_tournament.jpg`,
            `${origin}/images/ai/swari_3d_aviator_crash.jpg`,
            `${origin}/images/ai/swari_3d_mega_jackpot.jpg`
          ],
          areaServed: [
            "Worldwide",
            ...COUNTRY_OPTIONS.filter((c) => c.code !== "GLOBAL").map((c) => ({
              "@type": "Country",
              name: c.name
            }))
          ],
          knowsAbout: [
            "Online Sports Betting",
            "Live Betting & Scores",
            "Soccer Odds Worldwide",
            "Basketball, Ice Hockey & Tennis Betting",
            "Handball, Table Tennis & eSoccer",
            "Aviator Crash Games",
            "Casino Slots & Table Games",
            "Daily & Mega Jackpots",
            "Virtual Sports"
          ],
          description
        },
        {
          "@type": "ItemList",
          "@id": `${origin}/#sitelinks`,
          name: `${siteName} Worldwide Sections`,
          itemListElement: [
            { "@type": "SiteNavigationElement", position: 1, name: "Aviator", url: `${origin}/aviator`, description: `Play Aviator crash game with live multipliers and instant cashout on ${siteName}.` },
            { "@type": "SiteNavigationElement", position: 2, name: "Soccer Betting", url: `${origin}/?sport=football`, description: "Live and pre-match soccer odds across Premier League, La Liga, Champions League, and FKF." },
            { "@type": "SiteNavigationElement", position: 3, name: "Live Betting", url: `${origin}/live`, description: "Real-time in-play betting and live scores across multiple sports." },
            { "@type": "SiteNavigationElement", position: 4, name: "Jackpots", url: `${origin}/jackpots`, description: "Enter Daily and Mega Jackpot pools with fast payouts." },
            { "@type": "SiteNavigationElement", position: 5, name: "Casino", url: `${origin}/casino`, description: "Slots, Spins Tournament, roulette, blackjack, and instant games." },
            { "@type": "SiteNavigationElement", position: 6, name: "Virtual Sports", url: `${origin}/virtuals`, description: "Fast-paced 3D virtual football leagues and instant results." },
            { "@type": "SiteNavigationElement", position: 7, name: "SwariBet Mirror", url: "https://swari.shop/", description: `Access ${siteName} globally on swari.shop.` },
            { "@type": "SiteNavigationElement", position: 8, name: "Worldwide Sitemap", url: `${origin}/sitemap`, description: `Explore all ${siteName} worldwide sports, countries, and casino games.` }
          ]
        },
        {
          "@type": "BreadcrumbList",
          "@id": `${origin}/#breadcrumbs`,
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: `${origin}/` }
          ]
        },
        {
          "@type": "WebApplication",
          "@id": `${origin}/#webapp`,
          name: siteName,
          alternateName: ["Swari", "Swari Bet", "www.swaribet.shop", "swari.shop"],
          url: absCanonical,
          applicationCategory: "SportsApplication",
          operatingSystem: "All",
          browserRequirements: "Requires JavaScript",
          description,
          offers: {
            "@type": "Offer",
            price: "0",
            priceCurrency: "USD"
          }
        },
        {
          "@type": "FAQPage",
          mainEntity: [
            {
              "@type": "Question",
              name: `What betting games are available on ${siteName} (www.swaribet.shop & swari.shop)?`,
              acceptedAnswer: {
                "@type": "Answer",
                text: `${siteName} offers live and pre-match betting across 13 sports \u2014 soccer, basketball, tennis, ice hockey, handball, table tennis, eSoccer, cricket, rugby, baseball, American football, volleyball, and MMA / UFC \u2014 plus Daily and Mega Jackpots, virtual sports, Spins Tournament casino slots, roulette, blackjack, and Aviator crash games.`
              }
            },
            {
              "@type": "Question",
              name: `How do I deposit and withdraw on ${siteName}?`,
              acceptedAnswer: {
                "@type": "Answer",
                text: `Sign in to ${siteName} and open your Wallet to deposit or withdraw via M-Pesa, Airtel Money, SasaPay, AstroPay, or country deposit accounts. Deposits credit automatically once confirmed, and withdrawals pay strictly from your real balance.`
              }
            },
            {
              "@type": "Question",
              name: `Can I play Aviator and Mega Jackpots worldwide on ${siteName}?`,
              acceptedAnswer: {
                "@type": "Answer",
                text: `Yes. ${siteName} operates worldwide at www.swaribet.shop and swari.shop featuring Aviator and instant crash games with live chat and free bet rain, plus slots, roulette, blackjack, Daily Jackpots, and Mega Jackpots.`
              }
            }
          ]
        }
      ]
    }).replace(/</g, "\\u003c");
    let out = html.replace(
      /<meta\s+name="apple-mobile-web-app-title"\s+content="[^"]*"\s*\/>/i,
      `<meta name="apple-mobile-web-app-title" content="${safeSiteName}" />`
    ).replace(
      /<meta\s+name="application-name"\s+content="[^"]*"\s*\/>/i,
      `<meta name="application-name" content="${safeSiteName}" />`
    ).replace(
      /<meta\s+name="robots"\s+content="[^"]*"\s*\/>/i,
      `<meta name="robots" content="${robotsValue}" />`
    ).replace(
      /<meta\s+name="googlebot"\s+content="[^"]*"\s*\/>/i,
      `<meta name="googlebot" content="${robotsValue}" />`
    ).replace(
      /<meta\s+property="og:logo"\s+content="[^"]*"\s*\/>/i,
      `<meta property="og:logo" content="${safeOrgLogo}" />`
    ).replace(
      /<link\s+rel="canonical"\s+href="[^"]*"\s*\/>/i,
      `<link rel="canonical" href="${safeCanonical}" />`
    ).replace(
      /<link\s+rel="manifest"\s+href="\/manifest\.webmanifest[^"]*"\s*\/>/i,
      `<link rel="manifest" href="/manifest.webmanifest?v=${ogVersion}" />`
    ).replace(
      /<script\s+id="swaribet-jsonld"\s+type="application\/ld\+json">[\s\S]*?<\/script>/i,
      `<script id="swaribet-jsonld" type="application/ld+json">${dynamicJsonLd}</script>`
    );
    return out.replace(/<title>[^<]*<\/title>/i, `<title>${safeTitle}</title>`).replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/>/i,
      `<meta name="description" content="${safeDesc}" />`
    ).replace(
      /<meta\s+property="og:site_name"\s+content="[^"]*"\s*\/>/i,
      `<meta property="og:site_name" content="${safeSiteName}" />`
    ).replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/>/i,
      `<meta property="og:title" content="${safeTitle}" />`
    ).replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/i,
      `<meta property="og:description" content="${safeDesc}" />`
    ).replace(
      /<meta\s+property="og:url"\s+content="[^"]*"\s*\/>/i,
      `<meta property="og:url" content="${safeUrl}" />`
    ).replace(
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/>/i,
      `<meta property="og:image" content="${safeImg}" />`
    ).replace(
      /<meta\s+property="og:image:secure_url"\s+content="[^"]*"\s*\/>/i,
      `<meta property="og:image:secure_url" content="${safeImg}" />`
    ).replace(
      /<meta\s+property="og:image:alt"\s+content="[^"]*"\s*\/>/i,
      `<meta property="og:image:alt" content="${safeTitle}" />`
    ).replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/>/i,
      `<meta name="twitter:title" content="${safeTitle}" />`
    ).replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/>/i,
      `<meta name="twitter:description" content="${safeDesc}" />`
    ).replace(
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/>/i,
      `<meta name="twitter:image" content="${safeImg}" />`
    );
  }
  app.get("/ads.txt", (_req, res) => {
    res.status(200).set({
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600"
    }).send("google.com, pub-7581108995297209, DIRECT, f08c47fec0942fa0\n");
  });
  const SITEMAP_SPORTS_GALLERY = [
    { path: "/images/ai/swari_3d_football_live.jpg", title: "SwariBet Live Sportsbook \u2014 Global Football & In-Play Odds", caption: "Real-time odds across 13 worldwide sports on www.swaribet.shop & swari.shop" },
    { path: "/images/ai/auth_stadium_athlete_1797940756376.jpg", title: "SwariBet Worldwide Stadium Matchday", caption: "International soccer, basketball, tennis & championship odds" },
    { path: "/images/ai/stadium_banner_turf_1797940759122.jpg", title: "SwariBet Floodlit Pitch \u2014 Global Sports Betting", caption: "Live match centers, fast cashout, and instant payouts" },
    { path: "/images/ai/swari_3d_mega_jackpot.jpg", title: "SwariBet Mega Jackpot & Daily Jackpot Pools", caption: "Predict 13 Mega Jackpot or 9 Daily Jackpot fixtures" },
    { path: "/images/ai/slide_virtual_football_3d_1797796340366.jpg", title: "SwariBet 3D Virtual Football Leagues", caption: "Non-stop 24/7 virtual sports action and instant results" },
    { path: "/images/ai/casino_footballx_match_1797534789865.jpg", title: "Football X & Global Soccer Betting", caption: "Soccer crash multipliers and worldwide football markets" },
    { path: "/images/ai/casino_cricketx_sixer_1797534790204.jpg", title: "International Cricket & T20 Odds", caption: "Live IPL, ICC World Cup, and Test cricket markets" },
    { path: "/images/ai/casino_virtual_worldcup_1797534848771.jpg", title: "Virtual World Cup & Championship Odds", caption: "Instant virtual tournaments available globally" },
    { path: "/images/ai/casino_turbo_league_1797534850523.jpg", title: "Turbo League Fast Football Matches", caption: "Rapid league betting with instant payouts" },
    { path: "/images/ai/realistic_balloon_stadium_1797449869000.jpg", title: "SwariBet Stadium & Live Arena Games", caption: "Play sports and instant arena games worldwide" }
  ];
  const SITEMAP_CASINO_GALLERY = [
    { path: "/images/ai/swari_3d_spins_tournament.jpg", title: "SwariBet Daily Spins Frenzy Casino Tournament", caption: "Worldwide slot leaderboards, multipliers, and instant payouts" },
    { path: "/images/ai/swari_3d_aviator_crash.jpg", title: "Aviator Crash Game \u2014 Up to 30,000x Multiplier", caption: "Live chat, rain free bets, and dual cashout on www.swaribet.shop & swari.shop" },
    { path: "/images/ai/swari_3d_casino_vip.jpg", title: "SwariBet VIP Live Casino \u2014 Roulette & Blackjack", caption: "High-limit VIP casino studios open worldwide 24/7" },
    { path: "/images/ai/aviator_spribe_hero_1797762729836.jpg", title: "Official Aviator Spribe Crash Arena", caption: "Real-time provably fair crash game on SwariBet" },
    { path: "/images/ai/gates_olympus_throne_1797762731362.jpg", title: "Gates of Olympus 1000 Slot", caption: "Tumbling reels and 500x multiplier bombs on SwariBet Casino" },
    { path: "/images/ai/sweet_bonanza_realm_1797762731755.jpg", title: "Sweet Bonanza Global Slots", caption: "Cascading sugar wins and free spin multipliers" },
    { path: "/images/ai/roulette_vip_studio_1797762734144.jpg", title: "Lightning & VIP Roulette Studio", caption: "European & Lightning roulette tables with 500x multipliers" },
    { path: "/images/ai/spaceman_orbit_stage_1797762732560.jpg", title: "Spaceman Crash Casino", caption: "50% cashout and orbital multiplier thrills on SwariBet" },
    { path: "/images/ai/jetx_smartsoft_stage_1797762730120.jpg", title: "JetX Supersonic Crash Game", caption: "Launch and eject before explosion for instant winnings" }
  ];
  function resolveAbsoluteAssetUrl(baseHost, rawPath) {
    const clean = String(rawPath || "").trim();
    if (!clean) return `${baseHost}${DEFAULT_SERVER_LOGO_URL}`;
    if (/^https?:\/\//i.test(clean)) return clean;
    if (clean.startsWith("data:")) return `${baseHost}${DEFAULT_SERVER_LOGO_URL}`;
    return `${baseHost}${clean.startsWith("/") ? clean : `/${clean}`}`;
  }
  function escapeXml(s) {
    return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  }
  function escapeHtml2(s) {
    return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function getSitemapDomains(reqOrigin) {
    let cleanOrigin = String(reqOrigin || "").replace(/\/$/, "").trim();
    if (cleanOrigin) {
      if (cleanOrigin.startsWith("http://") && !cleanOrigin.includes("localhost") && !cleanOrigin.includes("127.0.0.1")) {
        cleanOrigin = `https://${cleanOrigin.slice("http://".length)}`;
      }
      return [cleanOrigin];
    }
    return ["https://www.swaribet.shop"];
  }
  function buildLogoImageItem(host, contextTitle) {
    const siteName = siteConfig.siteName || "SwariBet";
    return {
      loc: resolveAbsoluteAssetUrl(host, DEFAULT_SERVER_LOGO_URL),
      title: contextTitle ? `${siteName} Official Logo \u2014 ${contextTitle}` : `${siteName} Official Logo`,
      caption: `${siteName} (${host.replace(/^https?:\/\//, "")}) \u2014 Play \u2022 Bet \u2022 Win Big!`
    };
  }
  function buildPathCatalogForHost(host, filterSection) {
    const siteName = siteConfig.siteName || "SwariBet";
    const hostShort = host.replace(/^https?:\/\//, "");
    const entries = [];
    const seen = /* @__PURE__ */ new Set();
    const addEntry = (pathSuffix, changefreq, priority, extraImages, label, group) => {
      const normalizedSuffix = pathSuffix.startsWith("/") ? pathSuffix : `/${pathSuffix}`;
      const loc = `${host}${normalizedSuffix}`;
      if (seen.has(loc)) return;
      seen.add(loc);
      const dedupImgs = [];
      const seenImg = /* @__PURE__ */ new Set();
      const allImgs = [
        buildLogoImageItem(host, label),
        ...extraImages
      ];
      for (const im of allImgs) {
        if (!im.loc || seenImg.has(im.loc)) continue;
        seenImg.add(im.loc);
        dedupImgs.push(im);
      }
      entries.push({
        loc,
        pathSuffix: normalizedSuffix,
        changefreq,
        priority,
        images: dedupImgs,
        label,
        group
      });
    };
    const sportBanner = (idx) => {
      const item = SITEMAP_SPORTS_GALLERY[idx % SITEMAP_SPORTS_GALLERY.length];
      return {
        loc: resolveAbsoluteAssetUrl(host, item.path),
        title: item.title,
        caption: item.caption
      };
    };
    const casinoBanner = (idx) => {
      const item = SITEMAP_CASINO_GALLERY[idx % SITEMAP_CASINO_GALLERY.length];
      return {
        loc: resolveAbsoluteAssetUrl(host, item.path),
        title: item.title,
        caption: item.caption
      };
    };
    const includeSports = !filterSection || filterSection === "all" || filterSection === "sports";
    const includeCasino = !filterSection || filterSection === "all" || filterSection === "casino";
    if (!filterSection || filterSection === "all") {
      addEntry(
        "/",
        "hourly",
        "1.0",
        [
          { loc: resolveAbsoluteAssetUrl(host, "/logo-512x512.png"), title: `${siteName} Icon Badge \u2014 ${hostShort}` },
          ...SITEMAP_SPORTS_GALLERY.slice(0, 4).map((g) => ({
            loc: resolveAbsoluteAssetUrl(host, g.path),
            title: g.title,
            caption: g.caption
          })),
          ...SITEMAP_CASINO_GALLERY.slice(0, 4).map((g) => ({
            loc: resolveAbsoluteAssetUrl(host, g.path),
            title: g.title,
            caption: g.caption
          })),
          { loc: `${host}/api/og-image.jpg?kind=home`, title: `${siteName} Official Worldwide Card (${hostShort})` }
        ],
        `${siteName} Home (${hostShort})`,
        "core"
      );
    }
    if (includeSports) {
      addEntry("/live", "always", "0.96", [sportBanner(0), sportBanner(1), sportBanner(2), { loc: `${host}/api/og-image.jpg?kind=live`, title: `${siteName} Live Betting` }], "Live In-Play Betting", "sports");
      addEntry("/sports", "hourly", "0.94", [sportBanner(0), sportBanner(1), sportBanner(5), sportBanner(6)], "Global Sportsbook", "sports");
      addEntry("/jackpot", "daily", "0.93", [sportBanner(3), { loc: resolveAbsoluteAssetUrl(host, siteConfig.megaJackpotBgUrl || "/images/ai/swari_3d_mega_jackpot.jpg"), title: `${siteName} Mega Jackpot` }, { loc: `${host}/api/og-image.jpg?kind=jackpot`, title: `${siteName} Mega Jackpot Card` }], "Mega Jackpot", "sports");
      addEntry("/jackpots", "daily", "0.91", [sportBanner(3), sportBanner(1)], "Daily & Mega Jackpots", "sports");
      addEntry("/virtuals", "hourly", "0.89", [sportBanner(4), sportBanner(7), sportBanner(8), { loc: `${host}/api/og-image.jpg?kind=virtuals`, title: `${siteName} 3D Virtuals` }], "3D Virtual Sports", "sports");
      SPORTS_CATEGORIES.filter((s) => s.id !== "all").forEach((sport, idx) => {
        addEntry(
          `/?sport=${encodeURIComponent(sport.id)}`,
          "hourly",
          sport.id === "football" ? "0.93" : "0.86",
          [sportBanner(idx), sportBanner(idx + 1)],
          `${sport.label} Betting`,
          "sports"
        );
      });
      POPULAR_LEAGUES.forEach((league, idx) => {
        addEntry(
          `/?sport=${encodeURIComponent(league.sport)}&league=${encodeURIComponent(league.name)}`,
          "hourly",
          "0.84",
          [sportBanner(idx), sportBanner(idx + 2)],
          `${league.name} (${league.country})`,
          "leagues"
        );
      });
      COUNTRY_OPTIONS.forEach((country, idx) => {
        addEntry(
          `/?country=${encodeURIComponent(country.code)}`,
          "daily",
          country.code === "KE" || country.code === "GLOBAL" || country.code === "GB" || country.code === "US" ? "0.86" : "0.80",
          [sportBanner(idx), casinoBanner(idx)],
          `${siteName} ${country.name} (${country.currency})`,
          "countries"
        );
      });
      const cachedMatches = cache.get("sportscore_all_matches_v4");
      (cachedMatches?.data?.matches || []).slice(0, 80).forEach((m, idx) => {
        if (!m.id) return;
        const matchLabel = m.homeTeam && m.awayTeam ? `${m.homeTeam} vs ${m.awayTeam}` : `Match ${m.id}`;
        addEntry(
          `/match/${encodeURIComponent(m.id)}`,
          "hourly",
          "0.74",
          [
            { loc: `${host}/api/og-image.jpg?match=${encodeURIComponent(m.id)}`, title: `${matchLabel} Live Odds on ${siteName}` },
            sportBanner(idx)
          ],
          matchLabel,
          "matches"
        );
      });
    }
    if (includeCasino) {
      addEntry(
        "/casino",
        "daily",
        "0.95",
        [
          ...SITEMAP_CASINO_GALLERY.slice(0, 5).map((g) => ({
            loc: resolveAbsoluteAssetUrl(host, g.path),
            title: g.title,
            caption: g.caption
          })),
          { loc: `${host}/api/og-image.jpg?kind=casino`, title: `${siteName} Casino Lobby` }
        ],
        `${siteName} Casino Lobby`,
        "casino"
      );
      addEntry(
        "/aviator",
        "daily",
        "0.96",
        [
          casinoBanner(1),
          casinoBanner(3),
          { loc: `${host}/api/og-image.jpg?game=aviator`, title: `${siteName} Aviator Crash Game` }
        ],
        "Aviator Crash Game",
        "casino"
      );
      const casinoCategories = [
        { key: "Spins Tournament", label: "Spins Tournament", imgIdx: 0, priority: "0.92" },
        { key: "crash", label: "Crash Games", imgIdx: 1, priority: "0.90" },
        { key: "slots", label: "3D Video Slots", imgIdx: 4, priority: "0.88" },
        { key: "table", label: "VIP Table Games (Roulette & Blackjack)", imgIdx: 2, priority: "0.86" },
        { key: "instant", label: "Instant Win Games", imgIdx: 7, priority: "0.85" },
        { key: "virtual", label: "Virtual Casino Games", imgIdx: 8, priority: "0.85" }
      ];
      casinoCategories.forEach((cat) => {
        addEntry(
          `/casino?category=${encodeURIComponent(cat.key)}`,
          "daily",
          cat.priority,
          [casinoBanner(cat.imgIdx), casinoBanner(cat.imgIdx + 1)],
          cat.label,
          "casino"
        );
      });
      CASINO_GAMES.forEach((game, idx) => {
        const slug = game.slug || game.id;
        const customImg = siteConfig.casinoGameImages?.[game.id] || game.imageUrl;
        const gameImages = [
          {
            loc: resolveAbsoluteAssetUrl(host, customImg),
            title: `${game.title} (${game.provider}) \u2014 Play on ${siteName}`,
            caption: game.tagline || `${game.title} casino game on ${hostShort}`
          },
          casinoBanner(idx)
        ];
        addEntry(
          `/casino/play/${encodeURIComponent(slug)}`,
          "weekly",
          "0.82",
          gameImages,
          `${game.title} \u2014 ${game.provider}`,
          "casino"
        );
      });
    }
    if (!filterSection || filterSection === "all") {
      (siteConfig.slides || []).filter((s) => s.active).slice(0, 12).forEach((slide, idx) => {
        addEntry(
          `/?poster=${encodeURIComponent(slide.id)}`,
          "daily",
          "0.78",
          [
            {
              loc: resolveAbsoluteAssetUrl(host, slide.imageUrl || "/images/ai/swari_3d_spins_tournament.jpg"),
              title: slide.title || `${siteName} Promo`,
              caption: slide.subtitle || `${siteName} Worldwide Promotion`
            },
            { loc: `${host}/api/og-image.jpg?poster=${encodeURIComponent(slide.id)}`, title: slide.title || `${siteName} Promo Banner` }
          ],
          slide.title || `Promo ${idx + 1}`,
          "promos"
        );
      });
    }
    return entries;
  }
  function renderXmlUrlset(entries) {
    const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    const body = entries.map((u) => {
      const xhtmlXml = (u.alternates || []).map(
        (alt) => `
    <xhtml:link rel="alternate" hreflang="${escapeXml(alt.hreflang)}" href="${escapeXml(alt.href)}" />`
      ).join("");
      const imgXml = u.images.map(
        (img) => `
    <image:image>
      <image:loc>${escapeXml(img.loc)}</image:loc>
      <image:title>${escapeXml(img.title)}</image:title>${img.caption ? `
      <image:caption>${escapeXml(img.caption)}</image:caption>` : ""}
    </image:image>`
      ).join("");
      return `  <url>
    <loc>${escapeXml(u.loc)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>${xhtmlXml}${imgXml}
  </url>`;
    }).join("\n");
    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${body}
</urlset>
`;
  }
  app.get("/robots.txt", (req, res) => {
    const origin = getSitemapDomains(resolveOriginUrl(req))[0];
    const sitemapUrls = Array.from(
      /* @__PURE__ */ new Set([
        `${origin}/sitemap.xml`,
        `${origin}/sitemap-index.xml`,
        `${origin}/sitemap-sports.xml`,
        `${origin}/sitemap-casino.xml`
      ])
    );
    res.status(200).set({
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300"
    }).send(
      [
        "User-agent: *",
        "Allow: /",
        "Allow: /swaribet-logo.png",
        "Allow: /favicon.ico",
        "Allow: /favicon-48x48.png",
        "Allow: /favicon-96x96.png",
        "Allow: /favicon-144x144.png",
        "Allow: /favicon-192x192.png",
        "Allow: /apple-touch-icon.png",
        "Allow: /logo-512x512.png",
        "Allow: /manifest.webmanifest",
        "Allow: /sitemap.xml",
        "Allow: /sitemap-index.xml",
        "Allow: /sitemap-sports.xml",
        "Allow: /sitemap-casino.xml",
        "Allow: /api/app-icon.png",
        "Allow: /api/og-image.jpg",
        "Allow: /api/ai-post-cover/",
        "Allow: /images/ai/",
        "Disallow: /api/",
        "Disallow: /admin",
        "Disallow: /admin/",
        "",
        ...sitemapUrls.map((s) => `Sitemap: ${s}`),
        ""
      ].join("\n")
    );
  });
  app.get("/sitemap.xml", async (req, res) => {
    await syncSiteConfigFromFirestore().catch(() => {
    });
    const origin = resolveOriginUrl(req);
    const domains = getSitemapDomains(origin);
    const allEntries = domains.flatMap((host) => buildPathCatalogForHost(host, "all"));
    res.status(200).set({
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=300"
    }).send(renderXmlUrlset(allEntries));
  });
  app.get("/sitemap-index.xml", (req, res) => {
    const origin = getSitemapDomains(resolveOriginUrl(req))[0];
    const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    const sitemaps = Array.from(
      /* @__PURE__ */ new Set([
        `${origin}/sitemap.xml`,
        `${origin}/sitemap-sports.xml`,
        `${origin}/sitemap-casino.xml`
      ])
    );
    const body = sitemaps.map(
      (loc) => `  <sitemap>
    <loc>${escapeXml(loc)}</loc>
    <lastmod>${today}</lastmod>
  </sitemap>`
    ).join("\n");
    res.status(200).set({
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=300"
    }).send(
      `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${body}
</sitemapindex>
`
    );
  });
  app.get("/sitemap-www.swaribet.shop.xml", async (req, res) => {
    await syncSiteConfigFromFirestore().catch(() => {
    });
    const host = getSitemapDomains(resolveOriginUrl(req))[0];
    const entries = buildPathCatalogForHost(host, "all");
    res.status(200).set({ "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=300" }).send(renderXmlUrlset(entries));
  });
  app.get("/sitemap-swari.shop.xml", async (req, res) => {
    await syncSiteConfigFromFirestore().catch(() => {
    });
    const host = getSitemapDomains(resolveOriginUrl(req))[0];
    const entries = buildPathCatalogForHost(host, "all");
    res.status(200).set({ "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=300" }).send(renderXmlUrlset(entries));
  });
  app.get("/sitemap-swaribet.shop.xml", async (req, res) => {
    await syncSiteConfigFromFirestore().catch(() => {
    });
    const host = getSitemapDomains(resolveOriginUrl(req))[0];
    const entries = buildPathCatalogForHost(host, "all");
    res.status(200).set({ "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=300" }).send(renderXmlUrlset(entries));
  });
  app.get("/sitemap-sports.xml", async (req, res) => {
    await syncSiteConfigFromFirestore().catch(() => {
    });
    const domains = getSitemapDomains(resolveOriginUrl(req));
    const entries = domains.flatMap((host) => buildPathCatalogForHost(host, "sports"));
    res.status(200).set({ "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=300" }).send(renderXmlUrlset(entries));
  });
  app.get("/sitemap-casino.xml", async (req, res) => {
    await syncSiteConfigFromFirestore().catch(() => {
    });
    const domains = getSitemapDomains(resolveOriginUrl(req));
    const entries = domains.flatMap((host) => buildPathCatalogForHost(host, "casino"));
    res.status(200).set({ "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=300" }).send(renderXmlUrlset(entries));
  });
  app.get(["/sitemap", "/site-map"], async (req, res) => {
    await syncSiteConfigFromFirestore().catch(() => {
    });
    const origin = resolveOriginUrl(req).replace(/\/$/, "");
    const siteName = siteConfig.siteName || "SwariBet";
    const logoUrl = resolveAbsoluteAssetUrl(origin, DEFAULT_SERVER_LOGO_URL);
    const currentHostEntries = buildPathCatalogForHost(origin, "all");
    const renderLinkGrid = (items, badgeLabel) => items.map(
      (item) => `<a href="${escapeHtml2(item.loc)}" class="card-link">
              <div class="card-top">
                <span class="badge">${escapeHtml2(badgeLabel)}</span>
                <span class="freq">${escapeHtml2(item.changefreq)}</span>
              </div>
              <div class="card-title">${escapeHtml2(item.label || item.pathSuffix)}</div>
              <div class="card-url">${escapeHtml2(item.loc)}</div>
            </a>`
    ).join("");
    const htmlPage = `<!doctype html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml2(siteName)} Worldwide Sitemap | Sports, Casino &amp; Jackpots</title>
  <meta name="description" content="Official directory for ${escapeHtml2(siteName)} featuring all 13 global sports, leagues, countries, Aviator, and casino games." />
  <link rel="icon" href="/favicon.ico" sizes="any" />
  <link rel="canonical" href="${escapeHtml2(origin)}/sitemap" />
  <meta property="og:title" content="${escapeHtml2(siteName)} Worldwide Sitemap" />
  <meta property="og:logo" content="${escapeHtml2(logoUrl)}" />
  <meta property="og:image" content="${escapeHtml2(logoUrl)}" />
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: 'Plus Jakarta Sans', system-ui, -apple-system, 'Segoe UI', sans-serif; background: #071426; color: #FFFFFF; line-height: 1.5; }
    .wrap { max-width: 1240px; margin: 0 auto; padding: 24px 16px 56px; }
    .hero { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 20px; background: linear-gradient(135deg, #101F33 0%, #14243A 60%, #071426 100%); border: 1px solid #30445F; border-radius: 20px; padding: 24px; margin-bottom: 28px; }
    .hero-brand { display: flex; align-items: center; gap: 18px; flex-wrap: wrap; }
    .hero-brand img { width: 104px; height: auto; border-radius: 14px; border: 1px solid rgba(163,245,0,0.4); background: #071426; }
    h1 { margin: 0 0 6px; font-size: clamp(1.35rem, 2.5vw, 2rem); color: #FFFFFF; }
    .sub { margin: 0; color: #AAB6C8; font-size: 0.92rem; max-width: 680px; }
    .xml-links { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
    .xml-pill { display: inline-block; padding: 7px 12px; border-radius: 10px; background: rgba(163,245,0,0.12); border: 1px solid rgba(163,245,0,0.38); color: #A3F500; font-size: 0.78rem; font-weight: 700; text-decoration: none; }
    .xml-pill:hover { background: #A3F500; color: #071426; }
    .section-title { display: flex; align-items: center; justify-content: space-between; margin: 28px 0 14px; font-size: 1.1rem; font-weight: 800; color: #FFFFFF; padding-bottom: 8px; border-bottom: 1px solid #30445F; }
    .gallery { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 14px; margin-bottom: 24px; }
    .gallery-card { background: #101F33; border: 1px solid #30445F; border-radius: 14px; overflow: hidden; text-decoration: none; color: inherit; transition: border-color 0.2s; }
    .gallery-card:hover { border-color: #A3F500; }
    .gallery-card img { width: 100%; height: 132px; object-fit: cover; display: block; background: #071426; }
    .gallery-cap { padding: 10px 12px; font-size: 0.8rem; font-weight: 700; color: #FFFFFF; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); gap: 10px; }
    .card-link { display: block; background: #101F33; border: 1px solid #30445F; border-radius: 12px; padding: 12px 14px; text-decoration: none; transition: border-color 0.18s, transform 0.18s; }
    .card-link:hover { border-color: #A3F500; transform: translateY(-1px); }
    .card-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 5px; }
    .badge { font-size: 0.68rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; color: #FFB020; background: rgba(255,176,32,0.14); padding: 2px 7px; border-radius: 6px; }
    .freq { font-size: 0.68rem; color: #64748B; font-family: ui-monospace, monospace; }
    .card-title { font-size: 0.88rem; font-weight: 700; color: #FFFFFF; margin-bottom: 3px; }
    .card-url { font-size: 0.72rem; color: #00B8FF; word-break: break-all; font-family: ui-monospace, monospace; }
    .stats { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 10px; }
    .stat { background: #14243A; border: 1px solid #30445F; border-radius: 10px; padding: 8px 14px; font-size: 0.8rem; color: #AAB6C8; }
    .stat strong { color: #A3F500; }
  </style>
</head>
<body>
  <div class="wrap">
    <header class="hero">
      <div class="hero-brand">
        <a href="/"><img src="${escapeHtml2(logoUrl)}" alt="${escapeHtml2(siteName)} Official Logo" /></a>
        <div>
          <h1>${escapeHtml2(siteName)} Directory</h1>
          <p class="sub">Complete sportsbook, casino, virtuals, and jackpot directory \u2014 live sports, global leagues, country hubs, Aviator crash, jackpots, and VIP casino games.</p>
          <div class="xml-links">
            <a class="xml-pill" href="/">Home</a>
            <a class="xml-pill" href="/sitemap.xml">sitemap.xml</a>
            <a class="xml-pill" href="/sitemap-index.xml">sitemap-index.xml</a>
            <a class="xml-pill" href="/sitemap-sports.xml">sitemap-sports.xml</a>
            <a class="xml-pill" href="/sitemap-casino.xml">sitemap-casino.xml</a>
          </div>
          <div class="stats">
            <div class="stat"><strong>${currentHostEntries.length}</strong> Indexed Pages</div>
            <div class="stat"><strong>${CASINO_GAMES.length}</strong> Casino Games</div>
            <div class="stat"><strong>${COUNTRY_OPTIONS.length}</strong> Country Hubs</div>
          </div>
        </div>
      </div>
    </header>

    <h2 class="section-title">Worldwide Sports &amp; Jackpot Showcase</h2>
    <div class="gallery">
      ${SITEMAP_SPORTS_GALLERY.slice(0, 8).map(
      (g) => `<a class="gallery-card" href="/sports">
              <img src="${escapeHtml2(g.path)}" alt="${escapeHtml2(g.title)}" loading="lazy" />
              <div class="gallery-cap">${escapeHtml2(g.title)}</div>
            </a>`
    ).join("")}
    </div>

    <h2 class="section-title">Casino, Aviator &amp; Slots Showcase</h2>
    <div class="gallery">
      ${SITEMAP_CASINO_GALLERY.slice(0, 8).map(
      (g) => `<a class="gallery-card" href="/casino">
              <img src="${escapeHtml2(g.path)}" alt="${escapeHtml2(g.title)}" loading="lazy" />
              <div class="gallery-cap">${escapeHtml2(g.title)}</div>
            </a>`
    ).join("")}
    </div>

    <h2 class="section-title">Directory Links (${currentHostEntries.length})</h2>
    <div class="grid">
      ${renderLinkGrid(currentHostEntries, origin.replace(/^https?:\/\//, ""))}
    </div>
  </div>
</body>
</html>`;
    res.status(200).set({
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=1800"
    }).send(htmlPage);
  });
  app.all("/api/*", (_req, res) => {
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    res.status(404).json({ ok: false, error: "Service endpoint is currently unavailable." });
  });
  app.use((err, _req, res, _next) => {
    const status = typeof err?.status === "number" ? err.status : 500;
    if (!res.headersSent) {
      res.status(status).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 140) : "Internal server error."
      });
    }
  });
  process.on("unhandledRejection", (reason) => {
    console.warn("SwariBet unhandledRejection:", reason instanceof Error ? reason.message : String(reason));
  });
  process.on("uncaughtException", (err) => {
    console.warn("SwariBet uncaughtException:", err instanceof Error ? err.message : String(err));
  });
  const httpServer = http.createServer(app);
  if (process.env.NODE_ENV === "production") {
    const distPath = path8.resolve(__dirname3, "dist");
    app.use(
      express.static(distPath, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith(".html") || filePath.endsWith("sw.js") || filePath.endsWith("registerSW.js") || filePath.endsWith(".webmanifest")) {
            res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
            res.setHeader("Pragma", "no-cache");
            res.setHeader("Expires", "0");
          }
        }
      })
    );
    app.get("*", async (req, res) => {
      res.set({
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        Pragma: "no-cache",
        Expires: "0"
      });
      try {
        const rawHtml = fs8.readFileSync(path8.join(distPath, "index.html"), "utf8");
        const injected = await injectDynamicMetaTags(rawHtml, req);
        res.status(200).end(injected);
      } catch {
        res.sendFile(path8.join(distPath, "index.html"));
      }
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server: httpServer }
      },
      appType: "custom"
    });
    app.use(vite.middlewares);
    app.get("*", async (req, res, next) => {
      const url = req.originalUrl;
      if (url.startsWith("/api/")) {
        next();
        return;
      }
      try {
        const templatePath = path8.resolve(__dirname3, "index.html");
        let template = fs8.readFileSync(templatePath, "utf8");
        template = await vite.transformIndexHtml(url, template);
        const injected = await injectDynamicMetaTags(template, req);
        res.status(200).set({
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
          Pragma: "no-cache",
          Expires: "0"
        }).end(injected);
      } catch (e) {
        vite.ssrFixStacktrace(e);
        next(e);
      }
    });
  }
  const port = Number(process.env.PORT || 3e3);
  httpServer.listen(port, "0.0.0.0", () => {
    console.log(`SwariBet server running on http://0.0.0.0:${port}`);
    void hydratePermanentAdminConfigsFromFirestore().catch(() => {
    });
    void syncSiteConfigFromFirestore(true).catch(() => {
    });
    void getLiveSportsbookMatches().catch(() => {
    });
    void getGooglePublicCerts().catch(() => {
    });
    const refreshTimer = setInterval(() => {
      void triggerSportsbookRefresh().catch(() => {
      });
    }, 85e3);
    refreshTimer.unref?.();
    let lastBroadcastPayIso = "";
    const realtimeWatcherTimer = setInterval(() => {
      if (realtimeSseClients.size === 0) return;
      void syncSiteConfigFromFirestore(true).catch(() => {
      });
      void getRemotePaymentPublicConfig().then((remotePay) => {
        const iso = typeof remotePay?.updatedAtIso === "string" ? remotePay.updatedAtIso : "";
        if (iso && iso !== lastBroadcastPayIso) {
          if (lastBroadcastPayIso !== "") {
            broadcastRealtimeEvent("paymentConfig", { updatedAtIso: iso });
          }
          lastBroadcastPayIso = iso;
        }
      }).catch(() => {
      });
    }, 15e3);
    realtimeWatcherTimer.unref?.();
    const runScheduledAiCheck = async () => {
      if (!aiAutomationState.enabled) return;
      if (aiAutomationState.autoTextPopupsEnabled && (aiAutomationState.sportsTextAlertsEnabled || aiAutomationState.casinoTextAlertsEnabled) && !aiTextPopupsInFlight) {
        const intervalMs = Math.max(15, aiAutomationState.autoPopupIntervalMinutes || 180) * 6e4;
        if (Date.now() - (aiAutomationState.lastAutoPopupAtMs || 0) >= intervalMs) {
          const { key: apiKey } = await resolveGeminiApiKey().catch(() => ({ key: "" }));
          if (getFreeAiStatus(Boolean(apiKey)).anyConfigured) {
            aiAutomationState.lastAutoPopupAtMs = Date.now();
            persistAiAutomationSync();
            const scope = aiAutomationState.sportsTextAlertsEnabled && aiAutomationState.casinoTextAlertsEnabled ? "both" : aiAutomationState.sportsTextAlertsEnabled ? "sports" : "casino";
            await runAiTextOnlyPopups({
              scope,
              actorEmail: "system:ai-text-popups",
              sendWebPush: true
            }).catch(() => {
            });
          }
        }
      }
      if (aiAutoPostInFlight) return;
      const { dateKey, hour } = getNairobiDateAndHour();
      if (hour < aiAutomationState.dailyScheduleHourEat) return;
      if (aiAutomationState.dailyAutoPostEnabled && aiAutomationState.lastDailyRunEatDate !== dateKey) {
        aiAutomationState.lastDailyRunEatDate = dateKey;
        persistAiAutomationSync();
        await runAiAutoPostAndPublish({
          mode: "daily",
          actorEmail: "system:ai-daily-scheduler",
          publishAdvert: true
        }).catch(() => {
        });
      }
      if (aiAutomationState.dailyNewClientsPushEnabled && aiAutomationState.lastNewClientRunEatDate !== dateKey) {
        aiAutomationState.lastNewClientRunEatDate = dateKey;
        persistAiAutomationSync();
        await runAiAutoPostAndPublish({
          mode: "new_clients",
          actorEmail: "system:ai-new-client-scheduler",
          publishAdvert: false
        }).catch(() => {
        });
      }
    };
    const aiSchedulerBootTimer = setTimeout(() => {
      void runScheduledAiCheck();
    }, 12e3);
    aiSchedulerBootTimer.unref?.();
    const aiSchedulerTimer = setInterval(() => {
      void runScheduledAiCheck();
    }, 5 * 6e4);
    aiSchedulerTimer.unref?.();
  });
}
startServer();
