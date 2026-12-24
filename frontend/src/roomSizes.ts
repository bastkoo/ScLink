export type RoomSizes={room_size_1?:number;room_size_2?:number;room_size_3?:number}
export const roomSizes=(r:RoomSizes)=>[r.room_size_1??4,r.room_size_2??4,r.room_size_3??4]
