'use client';
import {createContext,useContext} from 'react';
import {collection,type Catalog} from './collection';
import {getSlots,type Slots} from './exhibition';
import {openingRooms} from './building';
export const Registry=createContext<{collection:Catalog;slots:Slots;projection?:Record<string,HTMLVideoElement>}>({collection,slots:getSlots(openingRooms)});
export const useRegistry=()=>useContext(Registry);
