export const species={"cat":"Mèo mướp mật ong","dog":"Cún tai caramel","hamster":"Hamster má bánh bao","capybara":"Capybara hạt dẻ","sparrow":"Chim sẻ má hồng","owl":"Cú mèo mắt sao","monkey":"Khỉ con mê chuối"}
export type Species=keyof typeof species
export type PetType={id:number;name:string;species:Species;level_two:number;level_three:number}
export type Companion={species:Species;level:number;name:string}
export type PetState={owned:(PetType&{level:number})[];sch:number;beans:number;unlock:number;pet:null|PetType&{level:number;fed:number;visible:boolean};choices:PetType[]}
export const stages=['','Bé con','Khôn lớn','Trưởng thành']

